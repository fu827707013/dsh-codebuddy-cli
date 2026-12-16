import { describe, expect, it } from 'vitest'
import { createCodeBuddyAdapter } from '../src/adapter.ts'
import { CodeBuddyCatalog, FALLBACK_CODEBUDDY_MODELS } from '../src/catalog.ts'

/** Minimal shim surface the adapter reads while building the model list. */
const shim = {
  baseUrl: () => 'http://127.0.0.1:1',
  token: async () => 'shim-secret',
} as unknown as Parameters<typeof createCodeBuddyAdapter>[0]['shim']

function adapter(enabled: readonly string[] | undefined) {
  const catalog = new CodeBuddyCatalog()
  // Model the post-fetch state: the upstream answer has replaced the fallback.
  catalog.set(FALLBACK_CODEBUDDY_MODELS, 1_700_000_000_000)
  return createCodeBuddyAdapter({
    shim,
    store: {} as unknown as Parameters<typeof createCodeBuddyAdapter>[0]['store'],
    catalog,
    enabledModels: () => enabled,
  })
}

describe('enabled models on the adapter offer surface', () => {
  it('narrows to the saved allowlist against an upstream catalog', async () => {
    const models = await adapter(['glm-5.3', 'hy4-preview']).adapter.listModels('codebuddy-cli')
    expect(models.map(model => model.id)).toEqual(['hy4-preview', 'glm-5.3'])
  })

  it('serves nothing when the saved allowlist has gone entirely stale', async () => {
    // #18: an all-stale allowlist must not widen back to every model.
    expect(await adapter(['retired-a', 'retired-b']).adapter.listModels('codebuddy-cli')).toEqual([])
  })

  it('serves the whole fallback roster rather than judging the selection against it', async () => {
    const catalog = new CodeBuddyCatalog()
    const fromFallback = createCodeBuddyAdapter({
      shim,
      store: {} as unknown as Parameters<typeof createCodeBuddyAdapter>[0]['store'],
      catalog,
      enabledModels: () => ['retired-a', 'retired-b'],
    })
    const models = await fromFallback.adapter.listModels('codebuddy-cli')
    expect(models.map(model => model.id)).toEqual(FALLBACK_CODEBUDDY_MODELS.map(model => model.id))
  })
})
