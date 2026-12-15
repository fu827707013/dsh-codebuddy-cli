import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Context } from '@deepseek-ai/cordis'
import LlmRuntime from '@deepseek-ai/dsh-llm'
import * as CodeBuddy from '../src/index.ts'
import type { CodeBuddyUpstreamModel } from '../src/upstream.ts'

/**
 * The live roster must reach DSH's model picker, not just the plugin's own
 * catalog object.
 *
 * DSH caches each provider's advertised models in the browser model directory
 * and reloads them on `llm/models-updated` (and on adapter registration). A
 * catalog swap without that announcement left the composer showing the static
 * fallback it had read at startup — the stale-model symptom this suite pins.
 */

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

const LIVE_MODELS: readonly CodeBuddyUpstreamModel[] = [
  {
    id: 'live-model',
    name: 'Live Model',
    contextWindow: 123_456,
    maxTokens: 4_567,
    supportsImages: true,
    reasoning: {
      supports: true,
      onlyReasoning: true,
      supportedEfforts: ['low', 'high'],
      defaultEffort: 'high',
      canDisableThinking: false,
    },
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

describe('live model catalog propagation', () => {
  it('replaces the fallback roster and emits llm/models-updated', async () => {
    root = await mkdtemp(join(tmpdir(), 'dsh-codebuddy-cli-catalog-'))
    vi.stubEnv('DSH_HOME', root)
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

    const fetchModels = vi.spyOn(CodeBuddy.CodeBuddyUpstreamClient.prototype, 'fetchModels')
      .mockResolvedValue([...LIVE_MODELS])
    const providers: string[] = []
    const ctx = new Context()
    context = ctx
    await ctx.plugin(LlmRuntime)
    ctx.on('llm/models-updated', (provider) => { providers.push(provider) })

    await ctx.plugin(CodeBuddy, { authFile: authPath })

    await vi.waitFor(() => {
      expect(providers).toContain('codebuddy-cli')
    })
    await vi.waitFor(() => {
      expect(ctx.llm.listProviders().map(provider => provider.id)).toContain('codebuddy-cli')
    })

    expect(fetchModels).toHaveBeenCalled()
    const models = await ctx.llm.listModels('codebuddy-cli')
    expect(models.map(model => model.id)).toEqual(['live-model', 'live-other'])
    // Billing metadata rides the live catalog, not the fallback.
    expect(models.find(model => model.id === 'live-model')?.name).toBe('Live Model · x0.42')
    expect(models.find(model => model.id === 'live-model')?.inputModalities).toContain('image')
    expect(models.find(model => model.id === 'live-other')?.inputModalities).toEqual(['text'])
  })
})
