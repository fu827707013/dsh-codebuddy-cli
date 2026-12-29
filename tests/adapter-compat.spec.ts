import { describe, expect, it } from 'vitest'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import { assertImageBudgets, REQUEST_IMAGE_BUDGETS } from '../src/adapter.ts'

/**
 * Host compatibility guard for the `llm-pi-ai` resolved profile.
 *
 * The plugin is a host extension: `@deepseek-ai/dsh-llm-pi-ai` is an external
 * dependency resolved from whichever DSH is installed, while the profile object
 * this plugin hands that adapter is built here. When the two drift, the failure
 * is a runtime TypeError inside the host — not a compile error in this repo —
 * and it surfaces to the user as a model-selector row reading
 *
 *     CodeBuddy CLI 加载失败：Cannot read properties of undefined (reading 'get')
 *
 * Missing image-budget fields are equally invisible until an image request,
 * where a missing `requestImageBudgetCount` turns the budget into `NaN` and the
 * attachment layer rejects it. These tests pin the fields that actually cross
 * the boundary so a future `llm-pi-ai` change cannot silently reintroduce a
 * blank provider row or a broken image turn.
 */

const here = dirname(fileURLToPath(import.meta.url))
const adapterSource = await readFile(join(here, '..', 'src', 'adapter.ts'), 'utf8')

/** Extract one balanced `{...}` object literal that follows `anchor`. */
function objectLiteralAfter(anchor: string): string {
  const start = adapterSource.indexOf(anchor)
  if (start < 0) throw new Error(`anchor not found in adapter.ts: ${anchor}`)
  const open = adapterSource.indexOf('{', start)
  let depth = 0
  for (let index = open; index < adapterSource.length; index += 1) {
    const char = adapterSource[index]
    if (char === '{') depth += 1
    else if (char === '}') {
      depth -= 1
      if (depth === 0) return adapterSource.slice(open, index + 1)
    }
  }
  throw new Error(`unbalanced object literal after: ${anchor}`)
}

describe('resolved profile carries every field the 0.4 host reads', () => {
  const literal = objectLiteralAfter('const profile: ResolvedPiAiProviderProfile =')

  it('declares modelErrors, which the host dereferences on every model lookup', () => {
    // `PiAiAdapter.modelOf` runs `profile.modelErrors.get(model)`, reached
    // from resolveModel -> modelInfo, which is exactly the path
    // buildModelCatalog walks for the model selector. An absent map there is
    // the reported TypeError, so this field is the fix.
    expect(literal).toContain('modelErrors')
  })

  it('declares the core resolved-profile fields', () => {
    for (const field of [
      'provider',
      'displayName',
      'streamIdleTimeoutMs',
      'retryPolicy',
      'configuredMaxTokens',
      'piProvider',
    ]) {
      expect(literal, `missing ${field}`).toContain(field)
    }
  })

  it('supplies an empty failure map rather than a populated one', () => {
    // This adapter performs no per-model validation of its own: its catalog is
    // fetched from the shim, so reporting no failures is the honest answer and
    // leaves every model routable instead of marking them INVALID_CONFIG.
    expect(literal).toMatch(/modelErrors:\s*new Map<[^>]*>\(\)/u)
  })

  it('spreads the resolved image budgets into the profile', () => {
    expect(literal).toContain('...REQUEST_IMAGE_BUDGETS')
    const budgets = objectLiteralAfter('const REQUEST_IMAGE_BUDGETS =')
    for (const field of [
      'maxRequestImageBytes',
      'maxRequestImages',
      'imageOffloadCountQuantum',
      'requestImageBudgetCount',
      'requestImagePixelBudget',
      'maxImageBytes',
    ]) {
      expect(budgets, `missing ${field}`).toContain(field)
    }
    // The public config spelling is not read from a resolved profile on 0.3/0.4;
    // keeping it instead of requestImageBudgetCount produced NaN budgets.
    expect(budgets).not.toContain('requestImageMaxBytes')
  })

  it('types the profile against the installed host declaration', () => {
    // DSH 0.4 is the only supported host, so the literal must satisfy
    // `ResolvedPiAiProviderProfile` directly; no cast may hide drift.
    expect(adapterSource).toContain('const profile: ResolvedPiAiProviderProfile =')
    expect(adapterSource).not.toContain('as unknown as ResolvedPiAiProviderProfile')
  })
})

describe('pi-ai host contract', () => {
  it('keeps llm-pi-ai external, so the profile must match the installed host', async () => {
    // If this package were bundled, the profile above would target the
    // vendored copy rather than the running host.
    const manifest = JSON.parse(await readFile(join(here, '..', 'package.json'), 'utf8')) as {
      peerDependencies?: Record<string, string>
    }
    expect(manifest.peerDependencies?.['@deepseek-ai/dsh-llm-pi-ai']).toBeDefined()
    expect(adapterSource).toContain("from '@deepseek-ai/dsh-llm-pi-ai'")
  })

  it('documents the failure the modelErrors field prevents', () => {
    expect(adapterSource).toContain("reading 'get'")
  })
})

describe('image request budget guard (#22)', () => {
  it('resolves the host formula to a positive integer rather than NaN', () => {
    // Mirrors dsh-llm-pi-ai 0.3.0/0.4.0's resolveImageRequestBudget:
    //   allocatedBytes = floor(maxRequestImageBytes / requestImageBudgetCount / 4) * 3
    //   maxImageBytes  = min(allocatedBytes, maxImageBytes ?? catalog ?? 1 MiB)
    // Before the fix requestImageBudgetCount was undefined and every step was NaN,
    // so attachment-local rejected the image with INVALID_ATTACHMENT_REF.
    const allocatedBytes = Math.floor(
      REQUEST_IMAGE_BUDGETS.maxRequestImageBytes / REQUEST_IMAGE_BUDGETS.requestImageBudgetCount / 4,
    ) * 3
    const maxImageBytes = Math.min(allocatedBytes, REQUEST_IMAGE_BUDGETS.maxImageBytes)
    expect(Number.isSafeInteger(maxImageBytes)).toBe(true)
    expect(maxImageBytes).toBe(786_432)
  })

  it('names the missing field instead of letting NaN reach the host', () => {
    const { requestImageBudgetCount: _ignored, ...withoutCount } = REQUEST_IMAGE_BUDGETS
    expect(() => { assertImageBudgets(withoutCount) })
      .toThrow(/image budget requestImageBudgetCount is missing/u)
  })

  it('rejects a non-positive or non-integer value with the field name', () => {
    expect(() => { assertImageBudgets({ ...REQUEST_IMAGE_BUDGETS, maxImageBytes: 0 }) })
      .toThrow(/image budget maxImageBytes must be a positive safe integer/u)
    expect(() => { assertImageBudgets({ ...REQUEST_IMAGE_BUDGETS, requestImageBudgetCount: 1.5 }) })
      .toThrow(/image budget requestImageBudgetCount must be a positive safe integer/u)
  })
})
