import { describe, expect, it } from 'vitest'
import { createCodeBuddyAdapter, narrowedModelLimit } from '../src/adapter.ts'
import type { CodeBuddyModelOverrides } from '../src/adapter.ts'
import { CodeBuddyCatalog, FALLBACK_CODEBUDDY_MODELS } from '../src/catalog.ts'

const shim = {
  baseUrl: () => 'http://127.0.0.1:1',
  token: async () => 'shim-secret',
} as unknown as Parameters<typeof createCodeBuddyAdapter>[0]['shim']

function adapter(getOverrides: () => CodeBuddyModelOverrides | undefined) {
  const catalog = new CodeBuddyCatalog()
  catalog.set(FALLBACK_CODEBUDDY_MODELS, 1_700_000_000_000)
  return createCodeBuddyAdapter({
    shim,
    store: {} as unknown as Parameters<typeof createCodeBuddyAdapter>[0]['store'],
    catalog,
    modelOverrides: getOverrides,
  })
}

describe('narrowedModelLimit (#19)', () => {
  it('takes a smaller positive override only', () => {
    expect(narrowedModelLimit(1_000_000, 330_000)).toBe(330_000)
    expect(narrowedModelLimit(1_000_000, 1_000_000)).toBe(1_000_000)
    expect(narrowedModelLimit(1_000_000, 2_000_000)).toBe(1_000_000)
    expect(narrowedModelLimit(1_000_000, undefined)).toBe(1_000_000)
    expect(narrowedModelLimit(1_000_000, 0)).toBe(1_000_000)
    expect(narrowedModelLimit(1_000_000, -1)).toBe(1_000_000)
    expect(narrowedModelLimit(1_000_000, 1.5)).toBe(1_000_000)
    expect(narrowedModelLimit(1_000_000, Number.NaN)).toBe(1_000_000)
  })
})

describe('per-model modelOverrides on the adapter (#19)', () => {
  it('lowers one model contextWindow and reads the override live', async () => {
    let overrides: CodeBuddyModelOverrides | undefined
    const built = adapter(() => overrides)

    const before = await built.adapter.resolveModel('codebuddy-cli', 'glm-5.3')
    expect(before.context?.contextWindow).toBe(1_000_000)

    overrides = { 'glm-5.3': { contextWindow: 330_000 } }
    const after = await built.adapter.resolveModel('codebuddy-cli', 'glm-5.3')
    expect(after.context?.contextWindow).toBe(330_000)

    // A value at or above the catalog value is ignored — only narrowing is allowed.
    overrides = { 'glm-5.3': { contextWindow: 2_000_000 } }
    expect((await built.adapter.resolveModel('codebuddy-cli', 'glm-5.3')).context?.contextWindow).toBe(1_000_000)
  })

  it('narrows maxTokens on the pi-ai model descriptor and leaves other models alone', async () => {
    const built = adapter(() => ({ 'glm-5.3': { maxTokens: 8_000 } }))
    const snapshot = (built.adapter as unknown as {
      current(): { models: { getModels(provider: string): Array<{ id: string; maxTokens: number }> } }
    }).current()
    const models = snapshot.models.getModels('codebuddy-cli')
    expect(models.find(model => model.id === 'glm-5.3')?.maxTokens).toBe(8_000)
    expect(models.find(model => model.id === 'deepseek-v4.1-flash')?.maxTokens).toBe(128_000)
  })

  it('reuses the built pi-ai descriptors until the catalog or overrides change', () => {
    const catalog = new CodeBuddyCatalog()
    catalog.set(FALLBACK_CODEBUDDY_MODELS, 1_700_000_000_000)
    let overrides: CodeBuddyModelOverrides | undefined
    const built = createCodeBuddyAdapter({
      shim,
      store: {} as unknown as Parameters<typeof createCodeBuddyAdapter>[0]['store'],
      catalog,
      modelOverrides: () => overrides,
    })
    const provider = () => (built.adapter as unknown as {
      current(): {
        profiles: Map<string, {
          piProvider?: { getModels(): Array<{ id: string; maxTokens: number }> }
        }>
      }
    }).current().profiles.get('codebuddy-cli')?.piProvider!

    const first = provider().getModels()
    // Repeated lookups with unchanged inputs reuse the same descriptor array.
    expect(provider().getModels()).toBe(first)

    overrides = { 'glm-5.3': { maxTokens: 8_000 } }
    const afterOverride = provider().getModels()
    expect(afterOverride).not.toBe(first)
    expect(afterOverride.find(model => model.id === 'glm-5.3')?.maxTokens).toBe(8_000)
    expect(provider().getModels()).toBe(afterOverride)

    catalog.set(FALLBACK_CODEBUDDY_MODELS.slice(0, 2), 1_700_000_000_001)
    const afterCatalog = provider().getModels()
    expect(afterCatalog).not.toBe(afterOverride)
    expect(afterCatalog.map(model => model.id))
      .toEqual(FALLBACK_CODEBUDDY_MODELS.slice(0, 2).map(model => model.id))
  })
})
