import { readdirSync, readFileSync } from 'node:fs'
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
 * every test while the real host silently keeps the plugin disabled.
 *
 * These assertions read the manifest fields themselves instead of comparing
 * them against hard-coded range literals:
 * - `devDependencies` pins the DSH packages installed in the development
 *   workspace and stands in for the host release line;
 * - `engines.dsh` and the matching `peerDependencies` ranges must accept those
 *   pinned versions, so bumping a devDependency without moving the engine or
 *   peer ranges turns this test red;
 * - every `@deepseek-ai/dsh-*` package imported by the host-side source must
 *   be a peer (and every peer must have a devDependency), so dropping a peer
 *   cannot hide behind a non-empty loop;
 * - the `@earendil-works/pi-ai` and `react` peer ranges must accept their
 *   devDependency versions, and `cordis` / `schemastery` must declare the same
 *   range in both places.
 *
 * package.json carries no semver dependency, so a small range matcher lives
 * here. It covers pinned versions, `^`, `~`, comparison operators and `||`
 * unions, applying npm's prerelease gating rule — enough for the manifest's
 * ranges without adding a third-party dependency.
 */

const here = dirname(fileURLToPath(import.meta.url))
const manifest = JSON.parse(
  await readFile(join(here, '..', 'package.json'), 'utf8'),
) as {
  engines?: Record<string, string>
  peerDependencies?: Record<string, string>
  devDependencies?: Record<string, string>
}

const engines = manifest.engines ?? {}
const peers = manifest.peerDependencies ?? {}
const devs = manifest.devDependencies ?? {}

const DSH_PREFIX = '@deepseek-ai/dsh-'
const PI_AI = '@earendil-works/pi-ai'
const SAME_RANGE_DEPS = ['@deepseek-ai/cordis', '@deepseek-ai/schemastery']

type SemVersion = { major: number; minor: number; patch: number; prerelease: string[] }
type Comparator = { operator: string; bound: SemVersion }

function parseSemVersion(text: string): SemVersion | undefined {
  const withoutBuild = text.trim().split('+')[0] ?? ''
  if (withoutBuild === '') return undefined
  const dash = withoutBuild.indexOf('-')
  const coreText = dash < 0 ? withoutBuild : withoutBuild.slice(0, dash)
  const prereleaseText = dash < 0 ? '' : withoutBuild.slice(dash + 1)
  const coreParts = coreText.split('.')
  if (coreParts.length !== 3) return undefined
  if (!coreParts.every(part => /^\d+$/u.test(part))) return undefined
  const major = Number(coreParts[0] ?? '')
  const minor = Number(coreParts[1] ?? '')
  const patch = Number(coreParts[2] ?? '')
  if (!Number.isSafeInteger(major) || !Number.isSafeInteger(minor) || !Number.isSafeInteger(patch)) {
    return undefined
  }
  const prerelease = prereleaseText === '' ? [] : prereleaseText.split('.')
  if (!prerelease.every(part => /^[0-9A-Za-z-]+$/u.test(part))) return undefined
  return { major, minor, patch, prerelease }
}

function comparePrereleaseId(left: string, right: string): number {
  const leftIsNumber = /^\d+$/u.test(left)
  const rightIsNumber = /^\d+$/u.test(right)
  if (leftIsNumber && rightIsNumber) {
    const difference = Number(left) - Number(right)
    return difference < 0 ? -1 : difference > 0 ? 1 : 0
  }
  if (leftIsNumber) return -1
  if (rightIsNumber) return 1
  return left === right ? 0 : (left < right ? -1 : 1)
}

function compareVersions(left: SemVersion, right: SemVersion): number {
  const leftCore = [left.major, left.minor, left.patch]
  const rightCore = [right.major, right.minor, right.patch]
  for (let index = 0; index < 3; index += 1) {
    const a = leftCore[index] ?? 0
    const b = rightCore[index] ?? 0
    if (a !== b) return a < b ? -1 : 1
  }
  const leftPre = left.prerelease
  const rightPre = right.prerelease
  if (leftPre.length === 0 && rightPre.length === 0) return 0
  if (leftPre.length === 0) return 1
  if (rightPre.length === 0) return -1
  const shared = Math.min(leftPre.length, rightPre.length)
  for (let index = 0; index < shared; index += 1) {
    const order = comparePrereleaseId(leftPre[index] ?? '', rightPre[index] ?? '')
    if (order !== 0) return order
  }
  return leftPre.length === rightPre.length ? 0 : (leftPre.length < rightPre.length ? -1 : 1)
}

/** Compile one range term (`0.4.0`, `^0.4.0-rc.1`, `~4.3.0`, `>=26.13.1`) to comparators. */
function compileRangeTerm(term: string): Comparator[] | undefined {
  if (term === '') return undefined
  let prefix = ''
  let rest = term
  for (const operator of ['>=', '<=', '^', '~', '>', '<', '=']) {
    if (term.startsWith(operator)) {
      prefix = operator
      rest = term.slice(operator.length)
      break
    }
  }
  const bound = parseSemVersion(rest)
  if (bound === undefined) return undefined
  if (prefix === '^') {
    const upper = bound.major > 0
      ? { major: bound.major + 1, minor: 0, patch: 0, prerelease: [] }
      : bound.minor > 0
        ? { major: 0, minor: bound.minor + 1, patch: 0, prerelease: [] }
        : { major: 0, minor: 0, patch: bound.patch + 1, prerelease: [] }
    return [{ operator: '>=', bound }, { operator: '<', bound: upper }]
  }
  if (prefix === '~') {
    const upper = { major: bound.major, minor: bound.minor + 1, patch: 0, prerelease: [] }
    return [{ operator: '>=', bound }, { operator: '<', bound: upper }]
  }
  return [{ operator: prefix === '' ? '=' : prefix, bound }]
}

function matchesComparator(version: SemVersion, comparator: Comparator): boolean {
  const order = compareVersions(version, comparator.bound)
  if (comparator.operator === '=') return order === 0
  if (comparator.operator === '>=') return order >= 0
  if (comparator.operator === '>') return order > 0
  if (comparator.operator === '<=') return order <= 0
  if (comparator.operator === '<') return order < 0
  return false
}

function satifiesSet(version: SemVersion, setText: string): boolean {
  const terms = setText.trim().split(/\s+/u).filter(term => term !== '')
  if (terms.length === 0) return false
  const comparators: Comparator[] = []
  for (const term of terms) {
    const compiled = compileRangeTerm(term)
    if (compiled === undefined) return false
    comparators.push(...compiled)
  }
  let prereleaseAllowed = false
  for (const comparator of comparators) {
    if (!matchesComparator(version, comparator)) return false
    // npm's gating rule: a prerelease version only matches when at least one
    // comparator names a prerelease of the same [major, minor, patch] tuple.
    if (comparator.bound.prerelease.length > 0
      && comparator.bound.major === version.major
      && comparator.bound.minor === version.minor
      && comparator.bound.patch === version.patch) prereleaseAllowed = true
  }
  return version.prerelease.length === 0 || prereleaseAllowed
}

function satifies(versionText: string, rangeText: string): boolean {
  const version = parseSemVersion(versionText)
  if (version === undefined) return false
  for (const set of rangeText.split('||')) {
    if (satifiesSet(version, set)) return true
  }
  return false
}

function isPinnedVersion(text: string): boolean {
  return parseSemVersion(text) !== undefined
}

function dshNames(source: Record<string, string>): string[] {
  return Object.entries(source)
    .filter(([name]) => name.startsWith(DSH_PREFIX))
    .map(([name]) => name)
    .sort((left, right) => left.localeCompare(right))
}

/** `@deepseek-ai/dsh-*` packages imported by host-side source files (not the client bundle). */
function hostDshImports(): string[] {
  const sourceDir = new URL('../src/', import.meta.url)
  const required: string[] = []
  for (const file of readdirSync(sourceDir)) {
    if (!/\.(ts|tsx)$/u.test(file)) continue
    const source = readFileSync(new URL(`../src/${file}`, import.meta.url), 'utf8')
    for (const line of source.split('\n')) {
      if (!line.trim().startsWith('import')) continue
      const found = /from\s+['"](@deepseek-ai\/dsh-[a-z0-9-]+)(?:\/[^'"]*)?['"]/u.exec(line)
      const name = found === null ? undefined : found[1]
      if (name !== undefined && !required.includes(name)) required.push(name)
    }
  }
  return required.sort((left, right) => left.localeCompare(right))
}

const dshDevs = dshNames(devs)
const dshPeers = dshNames(peers)

describe('DSH 0.4 compatibility manifest', () => {
  it('declares an engine range that accepts every DSH devDependency', () => {
    const engine = engines['dsh']
    expect(engine, 'engines.dsh must be declared').toBeDefined()
    expect(dshDevs.length).toBeGreaterThan(0)
    for (const name of dshDevs) {
      const version = devs[name] ?? ''
      expect(isPinnedVersion(version), `${name} must pin a version, got ${version}`).toBe(true)
      expect(satifies(version, engine ?? ''), `${name}@${version} must satisfy engines.dsh ${engine}`).toBe(true)
    }
  })

  it('keeps every DSH devDependency on one release line', () => {
    const first = dshDevs[0]
    expect(first, 'no DSH devDependency found').toBeDefined()
    const expected = first === undefined ? '' : devs[first] ?? ''
    for (const name of dshDevs) {
      expect(devs[name], `${name} drifted off the DSH devDependency line ${expected}`).toBe(expected)
    }
  })

  it('gives every host-side DSH import a devDependency and a peer range', () => {
    const imported = hostDshImports()
    expect(imported.length, 'no @deepseek-ai/dsh-* import found in host source').toBeGreaterThan(0)
    const engine = engines['dsh'] ?? ''
    for (const name of imported) {
      const version = devs[name]
      expect(version, `${name} is imported by host source but missing from devDependencies`).toBeDefined()
      const peer = peers[name]
      expect(peer, `${name} is imported by host source but missing from peerDependencies`).toBeDefined()
      expect(isPinnedVersion(version ?? ''), `${name} devDependency must pin a version`).toBe(true)
      expect(satifies(version ?? '', peer ?? ''), `${name}@${version} must satisfy peer range ${peer}`).toBe(true)
      expect(satifies(version ?? '', engine), `${name}@${version} must satisfy engines.dsh ${engine}`).toBe(true)
    }
  })

  it('pins a devDependency for every DSH peer and accepts it with the peer range', () => {
    expect(dshPeers.length).toBeGreaterThan(0)
    for (const name of dshPeers) {
      const version = devs[name]
      const peer = peers[name] ?? ''
      expect(version, `${name} is a peer but has no devDependency`).toBeDefined()
      expect(isPinnedVersion(version ?? ''), `${name} devDependency must pin a version`).toBe(true)
      expect(satifies(version ?? '', peer), `${name}@${version} must satisfy peer range ${peer}`).toBe(true)
    }
  })

  it('accepts the devDependency version with the pi-ai peer range', () => {
    const version = devs[PI_AI]
    const peer = peers[PI_AI]
    expect(version, `${PI_AI} is missing from devDependencies`).toBeDefined()
    expect(peer, `${PI_AI} is missing from peerDependencies`).toBeDefined()
    expect(isPinnedVersion(version ?? ''), `${PI_AI} devDependency must pin a version`).toBe(true)
    expect(satifies(version ?? '', peer ?? ''), `${PI_AI}@${version} must satisfy peer range ${peer}`).toBe(true)
  })

  it('matches cordis and schemastery peer ranges with their devDependencies', () => {
    for (const name of SAME_RANGE_DEPS) {
      const version = devs[name]
      const peer = peers[name]
      expect(version, `${name} is missing from devDependencies`).toBeDefined()
      expect(peer, `${name} is missing from peerDependencies`).toBeDefined()
      expect(version, `${name} peer range ${peer} must equal devDependency ${version}`).toBe(peer)
    }
  })

  it('accepts the react devDependency version with the react peer range', () => {
    const version = devs['react']
    const peer = peers['react']
    expect(version, 'react is missing from devDependencies').toBeDefined()
    expect(peer, 'react is missing from peerDependencies').toBeDefined()
    expect(isPinnedVersion(version ?? ''), 'react devDependency must pin a version').toBe(true)
    expect(satifies(version ?? '', peer ?? ''), `react@${version} must satisfy peer range ${peer}`).toBe(true)
  })

  it('accepts the running Node version with engines.node', () => {
    const range = engines['node']
    expect(range, 'engines.node must be declared').toBeDefined()
    const running = process.versions.node
    expect(running, 'process.versions.node must be available').toBeDefined()
    expect(satifies(running ?? '', range ?? ''), `Node ${running} must satisfy engines.node ${range}`).toBe(true)
  })
})
