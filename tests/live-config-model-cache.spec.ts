import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Context } from '@deepseek-ai/cordis'
import LlmRuntime from '@deepseek-ai/dsh-llm'
import * as CodeBuddy from '../src/index.ts'
import type { CodeBuddyUpstreamModel } from '../src/upstream.ts'
import { mountCodeBuddy, mountMemorySettings, writeLiveConfig } from './live-config-support.ts'

/**
 * Issue #31: model lookups reached `settings.describe()`, and the upstream
 * `SettingsForms.describe()` reloads the whole profile directory on every call
 * (`dsh-config-editor` `configuration()` -> `load()` -> `loadProfileDirectory()`).
 * On a plugin-heavy profile each call blocked the DSH Host main thread for
 * 1.5-2.2s. These tests pin that repeated model lookups never touch
 * `settings.describe()`, while config edits still reach the next lookup through
 * the Loader's volatile config references and change events.
 */

const LIVE_MODELS: readonly CodeBuddyUpstreamModel[] = [
  {
    id: 'live-model',
    name: 'Live Model',
    contextWindow: 123_456,
    maxTokens: 4_567,
    supportsImages: true,
    reasoning: { supports: true, onlyReasoning: true, supportedEfforts: ['low', 'high'], defaultEffort: 'high', canDisableThinking: false },
    billing: { credits: 'x0.42', free: false },
  },
  {
    id: 'live-other',
    name: 'Live Other',
    contextWindow: 64_000,
    maxTokens: 8_192,
    supportsImages: false,
    billing: { free: true },
  },
]

let context: Context | undefined
let root: string | undefined

afterEach(async () => {
  await context?.fiber.dispose()
  context = undefined
  if (root !== undefined) await rm(root, { recursive: true, force: true })
  root = undefined
  vi.restoreAllMocks()
  vi.unstubAllEnvs()
})

async function setup(config: Record<string, unknown> = {}, existingRoot?: string) {
  root = existingRoot ?? await mkdtemp(join(tmpdir(), 'dsh-codebuddy-cli-live-config-'))
  vi.stubEnv('DSH_HOME', root)
  vi.stubEnv('CODEBUDDY_CLI_AUTH_FILE', join(root, 'missing-cli-auth.info'))
  const ctx = new Context()
  context = ctx
  await ctx.plugin(LlmRuntime)
  const settings = mountMemorySettings(ctx)
  const plugin = await mountCodeBuddy(ctx, config)
  await vi.waitFor(() => {
    expect(ctx.llm.listProviders().map(provider => provider.id)).toContain('codebuddy-cli')
  })
  return { ctx, settings, plugin }
}

describe('live config reads on the model lookup path (#31)', () => {
  it('never calls settings.describe() for repeated listModels / resolveModelInfo reads', async () => {
    const { ctx, settings } = await setup()

    expect(settings.describe).not.toHaveBeenCalled()
    for (let index = 0; index < 20; index++) {
      const models = await ctx.llm.listModels('codebuddy-cli')
      expect(models.map(model => model.id)).toContain('glm-5.3')
      const resolved = await ctx.llm.resolveModelInfo('codebuddy-cli', 'glm-5.3')
      expect(resolved.context?.contextWindow).toBe(1_000_000)
    }
    expect(settings.describe).not.toHaveBeenCalled()
  })

  it('applies modelOverrides edits on the next lookup without describe()', async () => {
    const { ctx, settings, plugin } = await setup()

    expect((await ctx.llm.resolveModelInfo('codebuddy-cli', 'glm-5.3')).context?.contextWindow).toBe(1_000_000)

    await writeLiveConfig(ctx, plugin, settings, {
      modelOverrides: { 'glm-5.3': { contextWindow: 330_000, maxTokens: 8_000 } },
    }, 2)
    const narrowed = await ctx.llm.resolveModelInfo('codebuddy-cli', 'glm-5.3')
    expect(narrowed.context?.contextWindow).toBe(330_000)
    expect(narrowed.defaultMaxTokens).toBeUndefined()
    // Other models keep the catalog values.
    expect((await ctx.llm.resolveModelInfo('codebuddy-cli', 'glm-5.4')).context?.contextWindow).toBe(1_000_000)

    await writeLiveConfig(ctx, plugin, settings, { modelOverrides: {} }, 3)
    expect((await ctx.llm.resolveModelInfo('codebuddy-cli', 'glm-5.3')).context?.contextWindow).toBe(1_000_000)
    expect(settings.describe).not.toHaveBeenCalled()
  })

  it('applies an enabledModels edit to the next live-catalog listModels() without describe()', async () => {
    root = await mkdtemp(join(tmpdir(), 'dsh-codebuddy-cli-live-config-auth-'))
    const authPath = join(root, 'cli-auth.info')
    await writeFile(authPath, JSON.stringify({
      auth: {
        accessToken: 'test-access-token',
        refreshToken: 'test-refresh-token',
        expiresAt: Date.now() + 3_600_000,
        domain: 'www.codebuddy.cn',
      },
      account: { uid: 'test-uid', nickname: 'tester' },
    }), 'utf8')
    vi.spyOn(CodeBuddy.CodeBuddyUpstreamClient.prototype, 'fetchModels')
      .mockResolvedValue([...LIVE_MODELS])

    const { ctx, settings, plugin } = await setup({ authFile: authPath }, root)
    await vi.waitFor(async () => {
      expect((await ctx.llm.listModels('codebuddy-cli')).map(model => model.id))
        .toEqual(['live-model', 'live-other'])
    })

    await writeLiveConfig(ctx, plugin, settings, { enabledModels: ['live-model'] }, 2)
    expect((await ctx.llm.listModels('codebuddy-cli')).map(model => model.id)).toEqual(['live-model'])

    await writeLiveConfig(ctx, plugin, settings, { enabledModels: [] }, 3)
    expect((await ctx.llm.listModels('codebuddy-cli')).map(model => model.id))
      .toEqual(['live-model', 'live-other'])
    expect(settings.describe).not.toHaveBeenCalled()
  })

  it('caches the non-volatile settings fallback and retires it on a document update', async () => {
    root = await mkdtemp(join(tmpdir(), 'dsh-codebuddy-cli-plain-config-'))
    vi.stubEnv('DSH_HOME', root)
    vi.stubEnv('CODEBUDDY_CLI_AUTH_FILE', join(root, 'missing-cli-auth.info'))
    const ctx = new Context()
    context = ctx
    await ctx.plugin(LlmRuntime)
    const settings = mountMemorySettings(ctx)
    // A host calling apply() directly with a plain Config object has no live
    // references; it falls back to a cached describe() snapshot.
    await ctx.plugin({
      name: 'codebuddy-plain-config',
      inject: ['llm'],
      apply: (pluginCtx: Context) => {
        CodeBuddy.apply(pluginCtx, { authFile: join(root!, 'missing-cli-auth.info') } as never)
      },
    })
    await vi.waitFor(() => {
      expect(ctx.llm.listProviders().map(provider => provider.id)).toContain('codebuddy-cli')
    })

    expect((await ctx.llm.resolveModelInfo('codebuddy-cli', 'glm-5.3')).context?.contextWindow).toBe(1_000_000)
    await ctx.llm.listModels('codebuddy-cli')
    expect((await ctx.llm.resolveModelInfo('codebuddy-cli', 'glm-5.3')).context?.contextWindow).toBe(1_000_000)
    expect(settings.describe).toHaveBeenCalledTimes(1)

    await ctx.settings.update(CodeBuddy.CODEBUDDY_SETTINGS_NS, {
      modelOverrides: { 'glm-5.3': { contextWindow: 330_000 } },
    })
    ctx.emit('settings/document-updated', CodeBuddy.CODEBUDDY_SETTINGS_NS as never, 2)
    expect((await ctx.llm.resolveModelInfo('codebuddy-cli', 'glm-5.3')).context?.contextWindow).toBe(330_000)
    expect(settings.describe).toHaveBeenCalledTimes(2)
  })
})
