#!/usr/bin/env node
/**
 * Reproducible benchmark for Issue #31: repeated model lookups must not call
 * settings.describe() (whose upstream implementation reloads the whole profile
 * through ConfigEditor.load() -> loadProfileDirectory()).
 *
 * Usage:
 *   node scripts/bench-model-config-cache.mjs [path/to/lib/index.js]
 *   CODEBUDDY_PLUGIN_LIB=path/to/old/lib/index.js node scripts/bench-model-config-cache.mjs
 *
 * The default target is this checkout's built lib/index.js. Pass the built
 * lib/index.js of an older checkout to measure the before/after difference.
 *
 * The stand-in settings.describe() performs the same classes of work as the
 * upstream reload: read and parse the profile patch file, structuredClone the
 * entries, and stat/read package manifests across node_modules. It reports one
 * JSON line: reloadMs, lookups, totalMs, describeCalls, avgLookupMs.
 */
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { performance } from 'node:perf_hooks'
import { pathToFileURL } from 'node:url'
import { Context } from '@deepseek-ai/cordis'
import LlmRuntime from '@deepseek-ai/dsh-llm'

const libArg = process.argv[2] ?? process.env.CODEBUDDY_PLUGIN_LIB
const pluginUrl = libArg === undefined
  ? new URL('../lib/index.js', import.meta.url)
  : pathToFileURL(resolve(libArg))
const CodeBuddy = await import(pluginUrl)

const home = mkdtempSync(join(tmpdir(), 'dsh-codebuddy-bench-'))
const profileDir = join(home, 'profile')
const modulesDir = join(profileDir, 'node_modules')
mkdirSync(modulesDir, { recursive: true })

const packages = []
for (let index = 0; index < 240; index++) {
  const name = `bench-plugin-${index}`
  packages.push(name)
  const pkgDir = join(modulesDir, name)
  mkdirSync(pkgDir, { recursive: true })
  writeFileSync(join(pkgDir, 'package.json'), JSON.stringify({
    name,
    version: '1.0.0',
    dsh: { bundle: { patch: 'cordis.patch.yml' } },
  }))
}
const rows = []
for (let index = 0; index < 25; index++) {
  rows.push({
    id: `profile-row-${index}`,
    name: 'dsh-codebuddy-cli',
    config: {
      authFile: 'C:/missing-codebuddy.info',
      enabledModels: ['glm-5.4', 'glm-5.3', 'deepseek-v4.1-flash'],
      modelOverrides: { 'glm-5.3': { contextWindow: 330000 }, 'glm-5.4': { maxTokens: 8000 } },
      extra: 'z'.repeat(200),
    },
  })
}
const patchPath = join(profileDir, 'cordis.patch.yml')
writeFileSync(patchPath, JSON.stringify([{ insert: rows }], null, 2))

function reloadProfile() {
  const entries = JSON.parse(readFileSync(patchPath, 'utf8'))
  const cloned = structuredClone(entries)
  let checksum = cloned.length
  for (const name of packages) {
    const pkgDir = join(modulesDir, name)
    if (existsSync(join(pkgDir, 'package.json'))) {
      const manifest = JSON.parse(readFileSync(join(pkgDir, 'package.json'), 'utf8'))
      checksum += realpathSync(pkgDir).length + manifest.name.length
    }
  }
  return checksum
}

let describeCalls = 0
const settings = {
  configure: () => () => {},
  describe: () => {
    describeCalls++
    reloadProfile()
    return [{
      ns: 'codebuddy-cli',
      value: {
        authFile: join(home, 'missing-codebuddy.info'),
        enabledModels: [],
        modelOverrides: {},
        showDockOnOtherProviders: true,
        dockSegments: ['credit', 'provider'],
        showSidebarPanel: true,
        showPluginsConfig: true,
      },
      revision: 1,
      autoGenerate: false,
      applies: 'live',
    }]
  },
  update: async () => {},
}

process.env.DSH_HOME = join(home, 'dsh-home')
process.env.CODEBUDDY_CLI_AUTH_FILE = join(home, 'missing-cli-auth.info')
const ctx = new Context()
try {
  await ctx.plugin(LlmRuntime)
  ctx.provide('settings', settings)
  await ctx.plugin(CodeBuddy, { authFile: process.env.CODEBUDDY_CLI_AUTH_FILE })
  const waitStart = performance.now()
  while (!ctx.llm.listProviders().some(provider => provider.id === 'codebuddy-cli')) {
    await new Promise(done => setTimeout(done, 5))
    if (performance.now() - waitStart > 5000) throw new Error('provider did not register')
  }

  const reloadStart = performance.now()
  reloadProfile()
  const reloadMs = performance.now() - reloadStart
  describeCalls = 0

  const lookups = 20
  const start = performance.now()
  for (let index = 0; index < lookups; index++) {
    const models = await ctx.llm.listModels('codebuddy-cli')
    if (models.length === 0) throw new Error('no models returned')
    const resolved = await ctx.llm.resolveModelInfo('codebuddy-cli', 'glm-5.3')
    if (resolved.context?.contextWindow !== 1_000_000) throw new Error('unexpected context window')
  }
  const totalMs = performance.now() - start
  console.log(JSON.stringify({
    reloadMs: Number(reloadMs.toFixed(2)),
    lookups: lookups * 2,
    totalMs: Number(totalMs.toFixed(2)),
    describeCalls,
    avgLookupMs: Number((totalMs / (lookups * 2)).toFixed(3)),
  }))
} finally {
  await ctx.fiber.dispose()
  rmSync(home, { recursive: true, force: true })
}
