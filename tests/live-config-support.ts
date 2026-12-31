import { vi } from 'vitest'
import { Context } from '@deepseek-ai/cordis'
import type { SettingsNamespace } from '@deepseek-ai/dsh-settings'
import * as CodeBuddy from '../src/index.ts'

/**
 * Minimal settings service for plugin tests, recording every `describe()` call.
 *
 * The real `SettingsForms` service needs the host's `configEditor` and
 * `profileContext`; this fake exposes the surface the plugin touches
 * (`configure`, `describe`, `update`) so tests can pin how often the model
 * lookup path reads it.
 */
export interface MemorySettings {
  configure: ReturnType<typeof vi.fn>
  describe: ReturnType<typeof vi.fn>
  update: ReturnType<typeof vi.fn>
  /** Current stored document. */
  value(): Record<string, unknown>
}

export function mountMemorySettings(ctx: Context): MemorySettings {
  let stored: Record<string, unknown> = {}
  const settings: MemorySettings = {
    configure: vi.fn(() => () => {}),
    describe: vi.fn(() => [{
      ns: CodeBuddy.CODEBUDDY_SETTINGS_NS as SettingsNamespace,
      value: structuredClone(stored),
      revision: 1,
      autoGenerate: false,
      applies: 'live',
    }]),
    update: vi.fn(async (_ns: string, patch: Record<string, unknown>) => {
      stored = { ...stored, ...patch }
    }),
    value: () => stored,
  }
  ctx.provide('settings', settings as never)
  return settings
}

/** The fiber `ctx.plugin` returns, with the live parsed Config exposed. */
export interface MountedPlugin {
  ctx: Context
  effectiveConfig: Record<string, unknown>
}

export async function mountCodeBuddy(
  ctx: Context,
  config: Record<string, unknown> = {},
): Promise<MountedPlugin> {
  const fiber = ctx.plugin(CodeBuddy, config) as unknown as MountedPlugin
  await (fiber as unknown as PromiseLike<unknown>)
  return fiber
}

const VOLATILE_WRITE = Symbol.for('cosmokit.volatile.write')

/**
 * Apply one settings patch the way the DSH Loader does for a volatile-only
 * change: parse the merged raw config, update the plugin fiber's stable config
 * references in place, emit `loader/volatile-update` on that fiber, and emit
 * the settings service's `settings/document-updated` notification.
 */
export async function writeLiveConfig(
  ctx: Context,
  plugin: MountedPlugin,
  settings: MemorySettings | undefined,
  patch: Record<string, unknown>,
  revision = 1,
): Promise<void> {
  if (settings !== undefined) {
    await (settings.update as unknown as (ns: string, patch: Record<string, unknown>) => Promise<void>)(
      CodeBuddy.CODEBUDDY_SETTINGS_NS,
      patch,
    )
  }
  const current: Record<string, unknown> = {}
  for (const [key, ref] of Object.entries(plugin.effectiveConfig)) {
    current[key] = (ref as { get(): unknown }).get()
  }
  const parsed = CodeBuddy.Config({ ...current, ...patch } as never) as unknown as Record<string, { get(): unknown }>
  const paths: string[][] = []
  for (const [key, ref] of Object.entries(plugin.effectiveConfig)) {
    const target = ref as { get(): unknown } & Record<PropertyKey, unknown>
    const write = target[VOLATILE_WRITE]
    if (typeof write !== 'function') throw new Error(`Config field ${key} is not volatile`)
    ;(write as (value: unknown) => void).call(target, parsed[key]?.get())
    paths.push([key])
  }
  const loaderEvents = plugin.ctx as unknown as {
    emit(event: 'loader/volatile-update', paths: readonly (readonly string[])[]): void
  }
  loaderEvents.emit('loader/volatile-update', paths)
  ctx.emit('settings/document-updated', CodeBuddy.CODEBUDDY_SETTINGS_NS as SettingsNamespace, revision)
}
