import { readFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

/**
 * Guards the manifest-level half of DSH compatibility.
 *
 * DSH refuses a bundle whose `engines.dsh` (or, without it, every
 * `@deepseek-ai/dsh*` peer range) does not accept the running version. That
 * refusal is invisible to the TypeScript and runtime suites: they resolve the
 * installed devDependencies directly, so a stale `engines.dsh` still passes
 * every test while the real host silently keeps the plugin disabled. Pin the
 * declaration here so a future dependency bump cannot leave it behind.
 */

const here = dirname(fileURLToPath(import.meta.url))
const manifest = JSON.parse(
  await readFile(join(here, '..', 'package.json'), 'utf8'),
) as {
  engines?: Record<string, string>
  peerDependencies?: Record<string, string>
}

describe('DSH 0.4 compatibility manifest', () => {
  it('declares the 0.4 engine range accepted by the running host', () => {
    expect(manifest.engines?.['dsh']).toBe('^0.4.0-rc.1')
    expect(manifest.engines?.['node']).toBe('^24.22.3 || >=26.13.1')
  })

  it('aligns every DSH peer range with the 0.4.0-rc.1 package line', () => {
    const peers = manifest.peerDependencies ?? {}
    const dshPeers = Object.entries(peers)
      .filter(([name]) => name.startsWith('@deepseek-ai/dsh-'))
      .sort(([left], [right]) => left.localeCompare(right))
    expect(dshPeers.length).toBeGreaterThan(0)
    for (const [name, range] of dshPeers) {
      expect(range, `${name} must accept DSH 0.4.0-rc.1`).toBe('^0.4.0-rc.1')
    }
    expect(peers['@deepseek-ai/cordis']).toBe('~4.3.0')
    expect(peers['@deepseek-ai/schemastery']).toBe('~3.21.0')
    expect(peers['@earendil-works/pi-ai']).toBe('^1.11.0')
  })
})
