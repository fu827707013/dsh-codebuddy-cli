import { createServer } from 'node:http'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AccountStore } from '../src/account-store.ts'
import { CodeBuddyCredentialStore } from '../src/auth.ts'
import { accountModelId } from '../src/account-model-route.ts'
import { codeBuddyStatusHandler } from '../src/web-status.ts'
import type { CodeBuddyStatusRouteOptions } from '../src/web-status.ts'
import type { TraeAccountIntegration } from '../src/trae-integration.ts'
import { buildDockLine, dockLoadForPath, dockStatusPath } from '../src/client/credit-line.ts'
import type { CodeBuddyDockLoad, CodeBuddyModelSelectionProjection } from '../src/client/credit-line.ts'
import { CODEBUDDY_STATUS_PATH } from '../src/status-paths.ts'

const cleanup: (() => Promise<void>)[] = []
afterEach(async () => { await Promise.all(cleanup.splice(0).map(fn => fn())) })
const selection = (account: string, provider = 'codebuddy-cli'): CodeBuddyModelSelectionProjection =>
  ({ next: { provider, model: accountModelId(account, 'shared:model') }, lastUsed: null })
const load: CodeBuddyDockLoad = { phase: 'ok', value: { status: 'signed-in',
  credits: { total: 1400, accounts: [{ packageName: 'CodeBuddy', remain: 1400, size: 2000 }] },
  catalog: { rates: { 'shared:model': 'x1' }, names: { 'shared:model': 'Full model name' } } } }

describe('dock credit account routing', () => {
  it('uses next rather than lastUsed and safely encodes the account', () => {
    const projected = { ...selection('a:b/中'), lastUsed: selection('old').next }
    expect(dockStatusPath(projected)).toBe(`${CODEBUDDY_STATUS_PATH}?account=a%3Ab%2F%E4%B8%AD&provider=codebuddy-cli`)
  })
  it('keeps legacy status semantics and avoids queries for foreign or malformed selections', () => {
    expect(dockStatusPath({ next: { provider: 'codebuddy-cli', model: 'legacy' }, lastUsed: null })).toBe(CODEBUDDY_STATUS_PATH)
    expect(dockStatusPath(selection('one', 'other'))).toBeNull()
    expect(dockStatusPath({ next: { provider: 'codebuddy-cli', model: 'account:bad' }, lastUsed: null })).toBeNull()
  })
  it('hides the previous account balance immediately on a switch, including late replies', () => {
    const old = dockStatusPath(selection('one'))
    const current = dockStatusPath(selection('two'))
    expect(dockLoadForPath(current, old, load)).toEqual({ phase: 'loading' })
    expect(dockLoadForPath(current, current, load)).toBe(load)
    expect(dockLoadForPath(null, old, load)).toEqual({ phase: 'idle' })
  })
  it('resolves qualified model names and billing rates using upstream ids', () => {
    const line = buildDockLine(selection('one'), load, ['credit', 'model', 'rate'])
    expect(line.credits?.total).toBe(1400)
    expect(line.rate).toEqual({ rate: 'x1', name: 'Full model name' })
    expect(line.segments).toContainEqual({ kind: 'copy', key: 'dockModel', params: { model: 'Full model name' } })
  })
  it('shows TRAE operations instead of credits, and provider without inventing a billing rate', () => {
    const line = buildDockLine(selection('trae', 'trae'), { phase: 'ok', value: {
      status: 'signed-in', credits: { total: 500, accounts: [] },
      operations: { used: 3, quota: 58, remaining: 55 } } }, ['credit', 'provider', 'rate'])
    expect(line.credits).toBeNull()
    expect(line.rate).toBeNull()
    expect(line.segments).toContainEqual({ kind: 'copy', key: 'traeOperationsCompact', params: { remain: '55' } })
    expect(line.segments).toContainEqual({ kind: 'copy', key: 'dockProvider', params: { provider: 'TRAE' } })
  })
  it('shows used calls while the TRAE quota is still unknown', () => {
    const line = buildDockLine(selection('trae', 'trae'), { phase: 'ok', value: {
      status: 'signed-in', credits: { total: 500, accounts: [] }, operations: { used: 2 } } }, ['credit'])
    expect(line.credits).toBeNull()
    expect(line.segments).toEqual([{ kind: 'copy', key: 'traeOperationsUsed', params: { used: '2' } }])
  })
})

async function fixture() {
  const dir = await mkdtemp(join(tmpdir(), 'dock-credit-'))
  cleanup.push(() => rm(dir, { recursive: true, force: true }))
  const accounts = new AccountStore(join(dir, 'accounts.json'))
  for (const id of ['one', 'two', 'trae']) await accounts.add({
    id, uid: id, nickname: id, domain: 'www.codebuddy.cn',
    ...(id === 'trae' ? { provider: 'trae' as const, trae: {
      userId: id, accessToken: 'test-trae', host: 'https://api.trae.cn',
      expiresAtMs: Date.now() + 3600_000, edition: 'cn' as const, source: 'dsh' as const,
    } } : {}),
    accessToken: `test-${id}`, refreshToken: 'test-refresh', expiresAtMs: Date.now() + 3600_000,
  })
  const fetchCredits = vi.fn(async (credential: { uid: string }) => ({
    total: credential.uid === 'one' ? 1400 : 700, accounts: [],
  }))
  const traeStatus = vi.fn(async (_id?: string) => ({ status: 'signed-in' as const,
    credits: { total: 500, accounts: [] } }))
  const deps: CodeBuddyStatusRouteOptions = {
    accountStore: accounts, store: new CodeBuddyCredentialStore({ accountStore: accounts, refresh: async c => c }),
    client: { fetchCredits, fetchModels: async () => [{ id: 'shared:model', name: 'Full model name',
      contextWindow: 100000, maxTokens: 1000, supportsImages: false,
      billing: { credits: 'x1', free: false } }] }, models: () => [],
    trae: { status: traeStatus } as unknown as TraeAccountIntegration,
  }
  const server = createServer(codeBuddyStatusHandler(deps))
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))
  cleanup.push(() => new Promise<void>(resolve => server.close(() => resolve())))
  const { port } = server.address() as { port: number }
  const get = async (path: string) => {
    const response = await fetch(`http://127.0.0.1:${port}${path}`)
    return { status: response.status, data: await response.json() }
  }
  return { accounts, get, fetchCredits, traeStatus }
}

describe('owner-scoped status reads', () => {
  it('reads two CodeBuddy balances while TRAE is active without changing management', async () => {
    const { accounts, get, fetchCredits } = await fixture()
    await accounts.setActive('trae')
    const first = await get(dockStatusPath(selection('one'))!)
    const second = await get(dockStatusPath(selection('two'))!)
    expect(first.data).toMatchObject({ status: 'signed-in', nickname: 'one', credits: { total: 1400 },
      catalog: { names: { 'shared:model': 'Full model name' } } })
    expect(second.data).toMatchObject({ nickname: 'two', credits: { total: 700 } })
    expect(fetchCredits.mock.calls.map(([c]) => c.uid)).toEqual(['one', 'two'])
    expect((await accounts.read()).activeId).toBe('trae')
  })
  it('reads the selected TRAE owner while CodeBuddy is active', async () => {
    const { accounts, get, traeStatus, fetchCredits } = await fixture()
    await accounts.setActive('one')
    expect((await get(dockStatusPath(selection('trae', 'trae'))!)).data).toMatchObject({ credits: { total: 500 } })
    expect(traeStatus).toHaveBeenCalledWith('trae')
    expect(fetchCredits).not.toHaveBeenCalled()
    expect((await accounts.read()).activeId).toBe('one')
  })
  it('rejects deleted, empty, and wrong-provider owners instead of falling back', async () => {
    const { accounts, get, fetchCredits } = await fixture()
    await accounts.setActive('two')
    for (const path of [dockStatusPath(selection('missing'))!, dockStatusPath(selection('one', 'trae'))!,
      `${CODEBUDDY_STATUS_PATH}?account=&provider=codebuddy-cli`]) {
      expect((await get(path)).status).toBe(404)
    }
    expect(fetchCredits).not.toHaveBeenCalled()
  })
  it('reports the selected owner billing failure without displaying active TRAE credits', async () => {
    const { accounts, get, fetchCredits, traeStatus } = await fixture()
    await accounts.setActive('trae')
    fetchCredits.mockRejectedValueOnce(new Error('Billing unavailable'))
    const { data } = await get(dockStatusPath(selection('one'))!)
    expect(data).toMatchObject({ status: 'signed-in', nickname: 'one', creditsError: 'Billing unavailable' })
    expect(data).not.toHaveProperty('credits')
    expect(traeStatus).not.toHaveBeenCalled()
    expect((await accounts.read()).activeId).toBe('trae')
  })
})
