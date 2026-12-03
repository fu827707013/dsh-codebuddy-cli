import { describe, expect, it } from 'vitest'
import { CodeBuddyCatalog, FALLBACK_CODEBUDDY_MODELS } from '../src/catalog.ts'

describe('the model catalog load state', () => {
  it('starts unloaded while still serving the dispatch fallback', () => {
    const catalog = new CodeBuddyCatalog()
    expect(catalog.loaded).toBe(false)
    expect(catalog.current()).toHaveLength(FALLBACK_CODEBUDDY_MODELS.length)
  })

  it('flips loaded once an upstream answer is stored', () => {
    const catalog = new CodeBuddyCatalog()
    catalog.set([{ id: 'hy4std', name: 'HY4', contextWindow: 1_000_000, maxTokens: 8_192, supportsImages: true }])
    expect(catalog.loaded).toBe(true)
    expect(catalog.current().map(model => model.id)).toEqual(['hy4std'])
  })

  it('stays loaded when a later answer replaces the list', () => {
    const catalog = new CodeBuddyCatalog()
    catalog.set([])
    expect(catalog.loaded).toBe(true)
    expect(catalog.current()).toHaveLength(0)
  })
})
