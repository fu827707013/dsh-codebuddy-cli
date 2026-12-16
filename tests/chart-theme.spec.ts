import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

/**
 * The credit chart paints through CSS custom properties, and CSS variables are
 * only substituted in CSS properties — not in SVG presentation attributes.
 * `fill="var(--cb-chart-1)"` is an invalid paint value, so Chromium falls back
 * to black and every bar renders black (the reported defect). The paint must be
 * applied through the `style` property, which is a CSS declaration.
 *
 * This is a source contract: the chart lives in the browser bundle only, so the
 * Node test environment cannot render it and has to pin the shape instead.
 */
const source = readFileSync(
  fileURLToPath(new URL('../src/client/CreditStatsPanel.tsx', import.meta.url)),
  'utf8',
)

describe('chart paint uses CSS properties, not SVG presentation attributes', () => {
  it('sets the bar fill through style', () => {
    expect(source).toMatch(/style=\{\{\s*fill:/)
  })

  it('never passes a var() as a presentation attribute', () => {
    expect(source).not.toMatch(/fill=\{MODEL_COLORS/)
    expect(source).not.toMatch(/\bfill="var\(/)
    expect(source).not.toMatch(/\bstroke="var\(/)
    // The grid lines use the same mechanism.
    expect(source).toMatch(/style=\{\{\s*stroke:/)
  })
})
