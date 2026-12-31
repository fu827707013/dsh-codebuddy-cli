import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Context } from '@deepseek-ai/cordis'
import LlmRuntime from '@deepseek-ai/dsh-llm'
import * as CodeBuddy from '../src/index.ts'
import { mountCodeBuddy, mountMemorySettings, writeLiveConfig } from './live-config-support.ts'

let context: Context | undefined
let root: string | undefined

afterEach(async () => {
  await context?.fiber.dispose()
  context = undefined
  if (root !== undefined) await rm(root, { recursive: true, force: true })
  root = undefined
  vi.unstubAllEnvs()
})

describe('CodeBuddy Host settings integration', () => {
  it('exposes the provider directory entry, the settings section, and the fallback model list', async () => {
    root = await mkdtemp(join(tmpdir(), 'dsh-codebuddy-cli-settings-'))
    vi.stubEnv('DSH_HOME', root)
    vi.stubEnv('CODEBUDDY_CLI_AUTH_FILE', join(root, 'missing-cli-auth.info'))
    const ctx = new Context()
    context = ctx
    await ctx.plugin(LlmRuntime)
    const settings = mountMemorySettings(ctx)
    await mountCodeBuddy(ctx, {})

    // Registration rides on the loopback shim's listening event.
    await vi.waitFor(() => {
      expect(ctx.llm.listProviders().map(provider => provider.id)).toContain('codebuddy-cli')
    })
    expect(ctx.llm.listConfigurableProviders()).toContainEqual({
      provider: 'codebuddy-cli',
      displayName: 'CodeBuddy',
      settingsNs: 'codebuddy-cli',
      settingsPath: [],
      declared: false,
    })

    // The section is what the Models settings page joins on to render a card.
    const descriptor = ctx.settings.describe().find(entry => entry.ns === CodeBuddy.CODEBUDDY_SETTINGS_NS)
    expect(descriptor).toBeDefined()

    const models = await ctx.llm.listModels('codebuddy-cli')
    expect(models.map(model => model.id)).toContain('auto')
    expect(models.map(model => model.id)).toContain('deepseek-v4-pro')
    // The fallback catalog tracks the live `cli` roster, including the newer
    // models the CLI offers that older builds lacked.
    expect(models.map(model => model.id)).toContain('hy4std')
    expect(models.map(model => model.id)).toContain('glm-5.4')
    expect(models.map(model => model.id)).toContain('glm-5.3')

    // The billing rate rides the display name (and the advisory description)
    // so both the /model popup and the composer seat show it; the id and the
    // request path are untouched by this display-only decoration.
    const byId = new Map(models.map(model => [model.id, model]))
    // Since DSH 0.1.2 the composer seat renders the model name only, so both
    // the billing rate and the declared promo badges ride the name itself;
    // description stays untouched everywhere.
    expect(byId.get('glm-5.2')?.name).toBe('GLM-5.2 · x0.79 · 夜间折扣')
    expect(byId.get('glm-5.3')?.name).toBe('GLM-5.3 · x0.69')
    expect(byId.get('auto')?.name).toBe('Auto')
    expect(byId.get('glm-5.2')?.description).toBeUndefined()
    expect(byId.get('glm-5.3')?.description).toBeUndefined()

    // Thinking controls mirror what the upstream actually accepts. A declared
    // `supportedEfforts` row exposes exactly those efforts; an old-form row
    // (`{effort, summary}`, no ladder) still accepts the standard ladder, which
    // the official CLI also sends for it, so it exposes that ladder rather than
    // hiding the control — DeepSeek-V4.1-Flash appearing to have no effort
    // selector was this bug.
    const autoResolved = await ctx.llm.resolveModelInfo('codebuddy-cli', 'auto')
    expect(autoResolved.reasoning?.efforts.map(effort => effort.id).sort())
      .toEqual(['high', 'low', 'max', 'medium', 'xhigh'])
    const flashResolved = await ctx.llm.resolveModelInfo('codebuddy-cli', 'glm-5.3-flash')
    // No `off`: CodeBuddy has no wire spelling for it (ladder is low…max), so
    // offering it only produced a rejected `reasoning_effort: "off"` on Default.
    expect(flashResolved.reasoning?.efforts.map(effort => effort.id).sort()).toEqual(['high', 'low', 'max'])

    // Image modalities follow the per-model catalog flag (fallback list here):
    // every current `cli` model is image-capable.
    const modalities = new Map(models.map(model => [model.id, model.inputModalities]))
    expect(modalities.get('auto')).toContain('image')
    expect(modalities.get('glm-5.3')).toContain('image')

    // A settings write validates against the schema and persists.
    await ctx.settings.update(CodeBuddy.CODEBUDDY_SETTINGS_NS, { authFile: '/tmp/other-codebuddy.info' })
    const updated = ctx.settings.describe().find(entry => entry.ns === CodeBuddy.CODEBUDDY_SETTINGS_NS)
    expect((updated?.value as Record<string, unknown>)['authFile']).toBe('/tmp/other-codebuddy.info')
    // The plugin never touched describe() itself; both calls are this test's
    // own persistence checks (the section lookup above and this one).
    expect(settings.describe).toHaveBeenCalledTimes(2)
  })

  it('serves the fallback roster until upstream arrives and keeps dispatch whole', async () => {
    root = await mkdtemp(join(tmpdir(), 'dsh-codebuddy-cli-models-'))
    vi.stubEnv('DSH_HOME', root)
    vi.stubEnv('CODEBUDDY_CLI_AUTH_FILE', join(root, 'missing-cli-auth.info'))
    const ctx = new Context()
    context = ctx
    await ctx.plugin(LlmRuntime)
    const settings = mountMemorySettings(ctx)
    const plugin = await mountCodeBuddy(ctx, {})

    await vi.waitFor(() => {
      expect(ctx.llm.listProviders().map(provider => provider.id)).toContain('codebuddy-cli')
    })

    // Out of the box every model is offered.
    const before = await ctx.llm.listModels('codebuddy-cli')
    expect(before.length).toBe(CodeBuddy.FALLBACK_CODEBUDDY_MODELS.length)

    // While the built-in fallback is serving, a saved selection is not judged
    // against it: the fallback may predate the ids the user saved, so every
    // fallback row stays offered and the card flags the catalog as fallback.
    // The selection narrows the picker once an upstream catalog replaces it
    // (covered by tests/adapter-list-models.spec.ts).
    await writeLiveConfig(ctx, plugin, settings, { enabledModels: ['glm-5.3', 'hy4-preview'] }, 2)
    const after = await ctx.llm.listModels('codebuddy-cli')
    expect(after.length).toBe(CodeBuddy.FALLBACK_CODEBUDDY_MODELS.length)

    // Dispatch is unaffected: a session pinned to a de-selected model still
    // resolves, so unchecking a model never breaks work already in flight.
    const resolved = await ctx.llm.resolveModelInfo('codebuddy-cli', 'kimi-k3-1')
    expect(resolved.id).toBe('kimi-k3-1')

    // Clearing the selection restores the whole roster.
    await writeLiveConfig(ctx, plugin, settings, { enabledModels: [] }, 3)
    const restored = await ctx.llm.listModels('codebuddy-cli')
    expect(restored.length).toBe(CodeBuddy.FALLBACK_CODEBUDDY_MODELS.length)

    // A fully stale allowlist still cannot be judged against the fallback: the
    // upstream may serve those ids even though the bundled list does not. The
    // fallback stays whole; once upstream answers, the picker goes empty and
    // the card surfaces the unknown ids instead (#18).
    await writeLiveConfig(ctx, plugin, settings, { enabledModels: ['retired-a', 'retired-b'] }, 4)
    expect((await ctx.llm.listModels('codebuddy-cli')).length).toBe(CodeBuddy.FALLBACK_CODEBUDDY_MODELS.length)
  })

  it('applies per-model contextWindow overrides from settings and only allows narrowing (#19)', async () => {
    root = await mkdtemp(join(tmpdir(), 'dsh-codebuddy-cli-overrides-'))
    vi.stubEnv('DSH_HOME', root)
    vi.stubEnv('CODEBUDDY_CLI_AUTH_FILE', join(root, 'missing-cli-auth.info'))
    const ctx = new Context()
    context = ctx
    await ctx.plugin(LlmRuntime)
    const settings = mountMemorySettings(ctx)
    const plugin = await mountCodeBuddy(ctx, {})

    await vi.waitFor(() => {
      expect(ctx.llm.listProviders().map(provider => provider.id)).toContain('codebuddy-cli')
    })

    expect((await ctx.llm.resolveModelInfo('codebuddy-cli', 'glm-5.3')).context?.contextWindow).toBe(1_000_000)

    await writeLiveConfig(ctx, plugin, settings, {
      modelOverrides: { 'glm-5.3': { contextWindow: 330_000 } },
    }, 2)
    expect((await ctx.llm.resolveModelInfo('codebuddy-cli', 'glm-5.3')).context?.contextWindow).toBe(330_000)
    // Other models keep their catalog value.
    expect((await ctx.llm.resolveModelInfo('codebuddy-cli', 'kimi-k3-1')).context?.contextWindow).toBe(1_000_000)

    // An override at or above the catalog value is ignored (only narrowing).
    await writeLiveConfig(ctx, plugin, settings, {
      modelOverrides: { 'glm-5.3': { contextWindow: 2_000_000 } },
    }, 3)
    expect((await ctx.llm.resolveModelInfo('codebuddy-cli', 'glm-5.3')).context?.contextWindow).toBe(1_000_000)
    expect(settings.describe).not.toHaveBeenCalled()
  })
})
