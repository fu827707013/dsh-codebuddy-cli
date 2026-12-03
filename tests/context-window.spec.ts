import { createServer } from 'node:http'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import { createCodeBuddyAdapter, downwardContextWindow } from '../src/adapter.ts'
import { CodeBuddyCatalog, FALLBACK_CODEBUDDY_MODELS } from '../src/catalog.ts'
import { CodeBuddyContextWindowStore, CODEBUDDY_CONTEXT_WINDOWS_FILENAME } from '../src/context-window-store.ts'
import type { CodeBuddyCredentialStore } from '../src/auth.ts'
import type { CodeBuddyShim } from '../src/shim.ts'
import type { CodeBuddyStatusRouteOptions } from '../src/web-status.ts'
import { codeBuddyContextWindowHandler } from '../src/web-status.ts'

/**
 * Behavioural coverage of the "downward-only" context cap (user decision: the
 * 1M context is what CodeBuddy itself accepts, so the harness must not be told
 * about more; a smaller number may only narrow the local compaction judgement).
 *
 * The tests pin three separations:
 *
 * 1. the rule (`downwardContextWindow`) — a cap never widens, and garbage is
 *    ignored instead of crashing a model read;
 * 2. persistence (`CodeBuddyContextWindowStore`) — the write lands before the
 *    in-memory map changes, and a damaged document degrades to "no caps";
 * 3. the route — a widening request is refused with 400 rather than clamped, so
 *    the card can never show a number the adapter ignored.
 */

const CLEANUP: Array<() => Promise<void>> = []
afterAll(async () => {
  await Promise.all(CLEANUP.map(run => run()))
})

const dirs: string[] = []
afterAll(async () => {
  await Promise.all(dirs.map(dir => rm(dir, { recursive: true, force: true })))
})

async function tempStore(): Promise<{ store: CodeBuddyContextWindowStore; path: string }> {
  const dir = await mkdtemp(join(tmpdir(), 'codebuddy-context-'))
  dirs.push(dir)
  const path = join(dir, 'context-windows.json')
  return { store: new CodeBuddyContextWindowStore(path), path }
}

const UPSTREAM = 1_000_000
const NARROWER = 200_000

describe('downwardContextWindow', () => {
  it('applies a smaller cap and keeps the model when no cap is stored', () => {
    expect(downwardContextWindow(UPSTREAM, NARROWER)).toBe(NARROWER)
    expect(downwardContextWindow(UPSTREAM, undefined)).toBe(UPSTREAM)
  })

  it('never widens above the upstream length', () => {
    // CodeBuddy would reject the extra tokens, so advertising them would only
    // make the harness size prompts for a window the route cannot serve.
    expect(downwardContextWindow(UPSTREAM, 2_000_000)).toBe(UPSTREAM)
    expect(downwardContextWindow(UPSTREAM, UPSTREAM)).toBe(UPSTREAM)
  })

  it('ignores values that are not positive safe integers', () => {
    for (const value of [0, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY, Number.MAX_SAFE_INTEGER + 2]) {
      expect(downwardContextWindow(UPSTREAM, value)).toBe(UPSTREAM)
    }
  })
})

describe('CodeBuddyContextWindowStore', () => {
  it('writes the document before answering, so a restart reads the same caps', async () => {
    const { store, path } = await tempStore()
    expect(store.get()).toEqual({})
    await store.set('glm-5.2', NARROWER)
    expect(store.get()).toEqual({ 'glm-5.2': NARROWER })

    const written = JSON.parse(await readFile(path, 'utf8')) as {
      version: number
      contextWindows: Record<string, number>
    }
    expect(written.version).toBe(1)
    expect(written.contextWindows).toEqual({ 'glm-5.2': NARROWER })

    const reopened = new CodeBuddyContextWindowStore(path)
    await reopened.load()
    expect(reopened.get()).toEqual({ 'glm-5.2': NARROWER })
  })

  it('clears a cap with null and keeps the other entries', async () => {
    const { store } = await tempStore()
    await store.set('glm-5.2', NARROWER)
    await store.set('hy3', 96_000)
    await store.set('glm-5.2', null)
    expect(store.get()).toEqual({ hy3: 96_000 })
  })

  it('merges into the document on disk instead of replacing it', async () => {
    const { store, path } = await tempStore()
    // Another process (or a hand edit) added an entry the running instance has
    // not seen; a write must not drop it.
    await writeFile(path, JSON.stringify({ version: 1, contextWindows: { auto: 64_000 } }), 'utf8')
    await store.set('glm-5.2', NARROWER)
    expect(store.get()).toEqual({ auto: 64_000, 'glm-5.2': NARROWER })
  })

  it('treats a damaged document as "no caps" rather than failing to start', async () => {
    const { store, path } = await tempStore()
    await writeFile(path, '{"version":1,"contextWindows":{"glm-5.2":','utf8')
    await store.load()
    expect(store.get()).toEqual({})

    await writeFile(path, JSON.stringify({ version: 99, contextWindows: { 'glm-5.2': NARROWER } }), 'utf8')
    await store.load()
    expect(store.get()).toEqual({})

    // A per-entry typo drops that entry only, so an unrelated cap survives.
    await writeFile(path, JSON.stringify({ version: 1, contextWindows: { 'glm-5.2': -5, hy3: 96_000 } }), 'utf8')
    await store.load()
    expect(store.get()).toEqual({ hy3: 96_000 })
  })

  it('refuses to persist a value it would never apply', async () => {
    const { store } = await tempStore()
    await expect(store.set('glm-5.2', 0)).rejects.toThrow()
    await expect(store.set('glm-5.2', 1.5)).rejects.toThrow()
  })
})

describe('the adapter advertises the capped length', () => {
  it('narrows a model in the live getModels answer without touching the rest', async () => {
    const catalog = new CodeBuddyCatalog()
    catalog.set([...FALLBACK_CODEBUDDY_MODELS])
    const shim = { ready: Promise.resolve(), baseUrl: () => 'http://127.0.0.1:1', token: () => 'test', close: async () => {} } as unknown as CodeBuddyShim
    const store = { resolve: async () => undefined } as unknown as CodeBuddyCredentialStore
    let caps: Record<string, number> = {}
    const codebuddy = createCodeBuddyAdapter({ shim, store, catalog, contextWindows: () => caps })

    const lengths = async (ids: readonly string[]): Promise<Record<string, number | undefined>> => {
      const out: Record<string, number | undefined> = {}
      for (const id of ids) {
        // `listModels` deliberately carries no capacity: `LlmModelInfo` only has
        // identity fields, and the resolved view is what carries `context`.
        const resolved = await codebuddy.adapter.resolveModel('codebuddy-cli', id)
        out[id] = resolved.context?.contextWindow
      }
      return out
    }

    const upstream = await lengths(['glm-5.2', 'hy3'])
    expect(upstream['glm-5.2']).toBe(UPSTREAM)

    caps = { 'glm-5.2': NARROWER, hy3: 500_000 }
    const capped = await lengths(['glm-5.2', 'hy3'])
    expect(capped['glm-5.2']).toBe(NARROWER)
    // A cap above the upstream length is ignored in the same place the rule runs.
    expect(capped['hy3']).toBe(upstream['hy3'])

    // The catalog keeps declaring the upstream length; only the advertised
    // context moves, so a cleared cap restores it without a reload.
    expect(FALLBACK_CODEBUDDY_MODELS.find(info => info.id === 'glm-5.2')?.contextWindow).toBe(UPSTREAM)
    caps = {}
    expect((await lengths(['glm-5.2']))['glm-5.2']).toBe(UPSTREAM)
  })
})

describe('the context-window route', () => {
  /** Minimal deps: only `models` and the writer are consulted by this handler. */
  function deps(overrides: Partial<CodeBuddyStatusRouteOptions> = {}): CodeBuddyStatusRouteOptions {
    return {
      store: { resolve: async () => undefined } as unknown as CodeBuddyCredentialStore,
      client: { fetchCredits: async () => ({ total: 0, accounts: [] }) },
      models: () => [...FALLBACK_CODEBUDDY_MODELS],
      ...overrides,
    }
  }

  async function start(handlerDeps: CodeBuddyStatusRouteOptions): Promise<number> {
    const server = createServer(codeBuddyContextWindowHandler(handlerDeps))
    await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))
    const { port } = server.address() as { port: number }
    CLEANUP.push(() => new Promise<void>(resolve => server.close(() => resolve())))
    return port
  }

  const headers = (port: number): Record<string, string> => ({
    host: `127.0.0.1:${String(port)}`,
    origin: `http://127.0.0.1:${String(port)}`,
    'content-type': 'application/json',
  })

  async function post(port: number, body: unknown): Promise<{ status: number; json: Record<string, unknown> }> {
    const response = await fetch(`http://127.0.0.1:${String(port)}/plugins/dsh-codebuddy-cli/context-window`, {
      method: 'POST',
      headers: headers(port),
      body: JSON.stringify(body),
    })
    return { status: response.status, json: await response.json() as Record<string, unknown> }
  }

  it('persists a smaller cap and echoes the caps in effect', async () => {
    const seen: Array<[string, number | null]> = []
    const port = await start(deps({
      setContextWindow: async (model, window) => {
        seen.push([model, window])
        return { [model]: window ?? 0 }
      },
    }))
    const answer = await post(port, { model: 'glm-5.2', contextWindow: NARROWER })
    expect(answer.status).toBe(200)
    expect(seen).toEqual([['glm-5.2', NARROWER]])
    expect(answer.json['contextWindow']).toBe(NARROWER)
  })

  it('accepts null to clear the cap', async () => {
    const seen: Array<number | null> = []
    const port = await start(deps({
      setContextWindow: async (_model, window) => {
        seen.push(window)
        return {}
      },
    }))
    expect((await post(port, { model: 'glm-5.2', contextWindow: null })).status).toBe(200)
    expect(seen).toEqual([null])
  })

  it('refuses a widening request instead of storing a number it would ignore', async () => {
    let wrote = false
    const port = await start(deps({
      setContextWindow: async () => {
        wrote = true
        return {}
      },
    }))
    const answer = await post(port, { model: 'glm-5.2', contextWindow: UPSTREAM + 1 })
    expect(answer.status).toBe(400)
    expect(answer.json['upstreamContextWindow']).toBe(UPSTREAM)
    expect(wrote).toBe(false)

    expect((await post(port, { model: 'glm-5.2', contextWindow: UPSTREAM })).status).toBe(400)
  })

  it('rejects malformed bodies and unknown models', async () => {
    const port = await start(deps({ setContextWindow: async () => ({}) }))
    expect((await post(port, { model: 'glm-5.2' })).status).toBe(400)
    expect((await post(port, { model: '', contextWindow: 1 })).status).toBe(400)
    expect((await post(port, { model: 'glm-5.2', contextWindow: 12.5 })).status).toBe(400)
    expect((await post(port, { model: 'not-served', contextWindow: 1000 })).status).toBe(404)
  })

  it('answers 501 when the host cannot store a cap, and 405 for a read', async () => {
    const port = await start(deps())
    expect((await post(port, { model: 'glm-5.2', contextWindow: NARROWER })).status).toBe(501)

    const response = await fetch(`http://127.0.0.1:${String(port)}/plugins/dsh-codebuddy-cli/context-window`, {
      method: 'GET',
      headers: headers(port),
    })
    expect(response.status).toBe(405)
  })

  it('is served from the documented path', async () => {
    // The card hardcodes nothing: both halves import the shared constant.
    const { CODEBUDDY_CONTEXT_WINDOW_PATH } = await import('../src/status-paths.ts')
    expect(CODEBUDDY_CONTEXT_WINDOW_PATH).toBe('/plugins/dsh-codebuddy-cli/context-window')
    expect(CODEBUDDY_CONTEXT_WINDOWS_FILENAME).toBe('codebuddy-context-windows.json')
  })
})

describe('the plugin-config model overrides', () => {
  function adapter(
    caps: () => Readonly<Record<string, number>>,
    overrides: () => Readonly<Record<string, number>> | undefined,
  ) {
    const catalog = new CodeBuddyCatalog()
    catalog.set([...FALLBACK_CODEBUDDY_MODELS])
    const shim = {
      ready: Promise.resolve(), baseUrl: () => 'http://127.0.0.1:1', token: () => 'test', close: async () => {},
    } as unknown as CodeBuddyShim
    const store = { resolve: async () => undefined } as unknown as CodeBuddyCredentialStore
    return createCodeBuddyAdapter({ shim, store, catalog, contextWindows: caps, modelOverrides: overrides })
  }

  const length = async (codebuddy: ReturnType<typeof adapter>, id: string): Promise<number | undefined> =>
    (await codebuddy.adapter.resolveModel('codebuddy-cli', id)).context?.contextWindow

  it('prefers the config value over the local cap file', async () => {
    const codebuddy = adapter(() => ({ 'glm-5.2': NARROWER }), () => ({ 'glm-5.2': 300_000 }))
    expect(await length(codebuddy, 'glm-5.2')).toBe(300_000)
  })

  it('falls back to the file cap for models the config leaves alone', async () => {
    const codebuddy = adapter(() => ({ 'glm-5.2': NARROWER }), () => ({ hy3: 100_000 }))
    expect(await length(codebuddy, 'glm-5.2')).toBe(NARROWER)
    expect(await length(codebuddy, 'hy3')).toBe(100_000)
  })

  it('clamps a config value that asks for more than the catalog length', async () => {
    const codebuddy = adapter(() => ({}), () => ({ 'glm-5.2': UPSTREAM + 1 }))
    expect(await length(codebuddy, 'glm-5.2')).toBe(UPSTREAM)
  })

  it('answers the catalog length when the config disappears', async () => {
    let overrides: Record<string, number> | undefined = { 'glm-5.2': 300_000 }
    const codebuddy = adapter(() => ({}), () => overrides)
    expect(await length(codebuddy, 'glm-5.2')).toBe(300_000)
    overrides = undefined
    expect(await length(codebuddy, 'glm-5.2')).toBe(UPSTREAM)
  })
})
