/**
 * CodeBuddy models for DeepSeek Harness, reusing the CodeBuddy CLI's
 * sign-in. Registers the `codebuddy-cli` provider; streaming, tool calls,
 * compaction, and permissions stay Harness-owned.
 * @module dsh-codebuddy-cli
 */

import type { Context } from '@deepseek-ai/cordis'
import z from '@deepseek-ai/schemastery'
import type { SettingsNamespace } from '@deepseek-ai/dsh-settings'
import type {} from '@deepseek-ai/dsh-attachment'
import { CodeBuddyCredentialStore } from './auth.ts'
import { CodeBuddyCatalog } from './catalog.ts'
import { createCodeBuddyAdapter, CODEBUDDY_PROVIDER } from './adapter.ts'
import { createCodeBuddyShim } from './shim.ts'
import { CodeBuddyUpstreamClient } from './upstream.ts'
import { registerCodeBuddyStatusRoute } from './web-status.ts'
import { clearHostHeartbeat, writeHostHeartbeat } from './host-heartbeat.ts'
import { AccountStore } from './account-store.ts'
import { startOAuthLogin, pollOAuthLogin } from './oauth.ts'
import { ensureClientIdentity } from './upstream.ts'
import { installSettingsSectionCompat, resolveSettingsNamespaceCompat } from './settings-compat.ts'
import { CODEBUDDY_DOCK_SEGMENTS } from './status-paths.ts'
import type { CodeBuddyAutoCheckIn, CodeBuddyAutoCheckInPatch, CodeBuddyDockSegment } from './status-paths.ts'
import type { CodeBuddyEntrySwitches } from './status-paths.ts'
import { CodeBuddyContextWindowStore } from './context-window-store.ts'
import { isAutoCheckInDue, localDateKey, runAutoCheckIn } from './auto-check-in.ts'

export { CODEBUDDY_PROVIDER, CODEBUDDY_STREAM_IDLE_TIMEOUT_MS, createCodeBuddyAdapter, type CodeBuddyAdapter } from './adapter.ts'
export {
  CodeBuddyContextWindowStore,
  CODEBUDDY_CONTEXT_WINDOWS_FILENAME,
  codebuddyContextWindowsPath,
} from './context-window-store.ts'
export { createCodeBuddyShim, type CodeBuddyShim } from './shim.ts'
export {
  FALLBACK_CODEBUDDY_MODELS,
  CodeBuddyCatalog,
  filterEnabledModels,
  type CodeBuddyModelInfo,
} from './catalog.ts'
export {
  defaultAuthDirCandidates,
  defaultAuthDir,
  parseCodeBuddyAuth,
  CODEBUDDY_AUTH_FILE_ENV,
  CODEBUDDY_AUTH_FILENAME,
  CodeBuddyCredentialStore,
  codebuddyOwnAuthPath,
  type CodeBuddyAuthStatus,
  type CodeBuddyCredential,
} from './auth.ts'
export {
  classifyUpstreamError,
  normalizeCredits,
  prepareChatBody,
  regionOf,
  CodeBuddyUpstreamClient,
  type UpstreamErrorKind,
  type CodeBuddyChatResult,
  type CodeBuddyCredits,
  type CodeBuddyEffort,
  type CodeBuddyModelBilling,
  type CodeBuddyModelReasoning,
  type CodeBuddyRefreshOutcome,
  type CodeBuddyUpstreamModel,
  type CodeBuddyCreditAccount,
  type CodeBuddyUsageRow,
  type CodeBuddyUsageDaily,
  type CodeBuddyUsageStats,
} from './upstream.ts'
export {
  clientIdentityHeaders,
  resolveClientIdentity,
  resolveCodeBuddyCliVersion,
  userAgentFor,
  CODEBUDDY_IDE_NAME,
  CODEBUDDY_IDE_TYPE,
  CODEBUDDY_UNKNOWN_VERSION,
  type CodeBuddyClientIdentity,
} from './client-identity.ts'
export {
  CODEBUDDY_HOST_HEARTBEAT_FILENAME,
  clearHostHeartbeat,
  isHeartbeatProcessAlive,
  processStartTimeMs,
  readHostHeartbeat,
  codebuddyHostHeartbeatPath,
  type CodeBuddyHostHeartbeat,
} from './host-heartbeat.ts'

/** Stable Cordis plugin name. */
export const name = 'llm-codebuddy-cli'

/** The model registry required before the provider can register. */
export const inject = ['llm']

/**
 * Settings namespace owning the configuration card.
 *
 * DSH 0.1.2 dropped the `settingsNamespace()` branding function: a namespace is
 * a nominal string, validated by the type system where it is used rather than at
 * runtime by a function call. The brand is compile-time only, so this stays the
 * plain string it always was — every comparison, descriptor lookup, and `dsh`
 * config file still sees `'codebuddy-cli'`. It is cast once here so the public
 * constant carries the seam's type without pulling the brand helper into this
 * package (upstream DSH plugins, `dsh-llm-pi-ai` included, pass their namespaces
 * as plain string literals).
 *
 * DSH 0.2.1 addresses sections by Loader entry id instead, so reads and writes go
 * through the namespace resolved by `settingsCompatNamespace()` below rather than
 * this constant directly.
 */
export const CODEBUDDY_SETTINGS_NS = 'codebuddy-cli' as SettingsNamespace

/**
 * The namespace the settings provider actually uses.
 *
 * Managed forms (DSH 0.2.1) derive the section from the profile entry and use its
 * id (`llm-codebuddy-cli`) — writing to the constant there would target a section
 * that does not exist. The constant remains the fallback for a context that
 * cannot name its entry.
 */
function settingsCompatNamespace(ctx: Context): SettingsNamespace {
  return resolveSettingsNamespaceCompat(ctx, CODEBUDDY_SETTINGS_NS)
}

/**
 * The composer line's segment names, owned by the wire contract module so the
 * browser half and this schema read the same list.
 */
export const DOCK_SEGMENTS = CODEBUDDY_DOCK_SEGMENTS
export type DockSegment = CodeBuddyDockSegment

/**
 * The segments a document that never set `dockSegments` renders.
 *
 * Provider is on because it is the only place the provider name appears;
 * `credit` is the row's reason to exist. Model is off because the composer's
 * picker already shows it.
 */
export const DEFAULT_DOCK_SEGMENTS: DockSegment[] = ['credit', 'provider']

/** Plugin configuration. */
export interface Config {  /** Explicit CodeBuddy CLI auth-file path, overriding env and platform defaults. */
  authFile?: string
  /**
   * Allowlist of CodeBuddy model ids the model pickers offer.
   *
   * The CodeBuddy roster is long (15 rows and growing), and the composer's
   * model seat lists every served model at once. This narrows what the pickers
   * show without touching dispatch: an absent or empty list means the whole
   * catalog, so an untouched install behaves exactly as before, and a session
   * already pinned to a de-selected model keeps working.
   */
  enabledModels?: string[]
  /**
   * Whether the composer credit line stays visible on a foreign provider.
   *
   * The row is meant for CodeBuddy credit, so it only carries a figure while a
   * CodeBuddy model is selected. On another provider it degrades to the current
   * provider and model name — which the composer's own model picker already
   * shows — while still occupying a share of the dock, the flex line it holds
   * together with the host's session-stats strip. On a narrow viewport that
   * extra segment can push the host's rounds and token figures into ellipsis.
   *
   * The row therefore stays by default (the name is still useful, and a row that
   * vanished on every provider switch would shift the composer's layout) but can
   * be turned off from the plugin's own settings card.
   */
  showDockOnOtherProviders?: boolean
  /**
   * Which pieces the composer line shows, in a fixed render order.
   *
   * `provider` is the only segment that names where the model comes from, so it
   * stays on by default: the composer's own picker shows the model but not its
   * provider, and dropping it would leave a CodeBuddy model looking like any
   * other. `model` repeats what that picker already shows, so it is off by
   * default — that duplication is what pushed the host's session stats into
   * ellipsis on a narrow dock. `credit` is the row's original purpose and
   * `rate` only appears when the catalog knows the multiplier (a missing entry
   * never renders a guessed figure).
   *
   * An empty array is honoured as "no segments": the row then renders nothing,
   * which is a legitimate choice rather than a misconfiguration.
   */
  dockSegments?: DockSegment[]
  /** Whether the main sidebar renders the CodeBuddy CLI row and its panel. */
  showSidebarPanel?: boolean
  /** Whether the Plugins page shows the bundle/row configuration for this plugin. */
  showPluginsConfig?: boolean
  /**
   * Per-model overrides merged on top of the live CodeBuddy catalog.
   *
   * The Host's model page persists only fields the schema declares, so a
   * narrower `contextWindow` lives here (issue #19). A value above the
   * catalog length is never applied: the upstream route rejects the extra
   * tokens, and advertising them would only make the harness plan a window it
   * cannot serve (see `downwardContextWindow`). The card's own editor writes
   * the local cap file instead; a config value wins over that file.
   */
  modelOverrides?: Record<string, { contextWindow?: number }>
  /**
   * Whether the host signs every stored account in once per day.
   *
   * Stored in the settings document rather than the card so the schedule
   * survives a restart and stays editable outside the card. The scheduler runs
   * only while DSH is up; a launch that misses the configured minute catches up
   * on the next launch of the same day.
   */
  autoCheckIn?: boolean
  /** Local wall-clock `HH:mm` for that daily check-in. */
  autoCheckInTime?: string

}

/**
 * One live config field exposed by schemastery's volatile resolver.
 *
 * When any field of a Config schema is marked `volatile`, the loader hands the
 * plugin its values as references rather than plain data: parsing such a schema
 * yields an object carrying `Symbol.for('cosmokit.volatile.write')` whose
 * `get()` returns an immutable snapshot (`isVolatile` in `@deepseek-ai/cosmokit`).
 */
interface VolatileValue<T> {
  get: () => T
}

/** Read a value that may be a volatile config reference. */
function unwrapVolatileValue<T>(value: unknown): T {
  if (typeof value === 'object' && value !== null && typeof (value as { get?: unknown }).get === 'function') {
    return (value as VolatileValue<T>).get()
  }
  return value as T
}

/** Detach the plain Config view from the loader's volatile fields. */
function unwrapConfig(value: unknown): Config {
  if (typeof value !== 'object' || value === null) return {}
  const out: Record<string, unknown> = {}
  for (const [key, field] of Object.entries(value)) out[key] = unwrapVolatileValue(field)
  return out as Config
}

/**
 * The plugin's configuration schema.
 *
 * Every field is marked `volatile` because DSH 0.2.1 builds settings forms from
 * volatile fields only (`volatileForm` in `dsh-settings` skips an entry outright
 * when nothing in its schema is volatile). This plugin disables the generated
 * page in favour of its own card, but the marker still keeps the values live: a
 * volatile field is re-read from the settings document instead of being frozen at
 * composition time.
 *
 * The public type stays the plain `Config` shape for plugin consumers; the loader
 * resolves these top-level fields to volatile references, which `unwrapConfig`
 * collapses back at every read.
 */
export const Config: z<Config> = z.object({
  authFile: z.string().description('CodeBuddy CLI auth file (defaults to the CLI\'s own location)').volatile(),
  enabledModels: z.array(z.string()).description('Model ids offered in the model pickers (empty means every model)').volatile(),
  showDockOnOtherProviders: z.boolean()
    .description('Keep the composer credit line visible while another provider (not CodeBuddy) is selected')
    .default(true)
    .volatile(),
  dockSegments: z.array(z.union(DOCK_SEGMENTS.map((segment) => z.const(segment))))
    .description('Pieces shown in the composer credit line, in render order (default: credit + provider)')
    .default(DEFAULT_DOCK_SEGMENTS)
    .volatile(),
  showSidebarPanel: z.boolean()
    .description('Show the CodeBuddy CLI entry in the main sidebar')
    .default(true)
    .volatile(),
  showPluginsConfig: z.boolean()
    .description('Show the CodeBuddy CLI configuration on the Plugins page')
    .default(true)
    .volatile(),
  modelOverrides: z.dict(z.object({
    contextWindow: z.number().min(1).step(1)
      .description('Context length the harness plans for this model; values at or above the catalog length are ignored'),
  }))
    .description('Per-model overrides merged over the live catalog (like dsh-llm-deepseek modelOverrides)')
    .default({})
    .volatile(),
  autoCheckIn: z.boolean()
    .description('Check in every stored CodeBuddy account once per day while DSH is running')
    .default(false)
    .volatile(),
  autoCheckInTime: z.string()
    .description('Local HH:mm time of that daily auto check-in')
    .default('09:00')
    .volatile(),
}) as unknown as z<Config>

/**
 * Start the loopback endpoint, register the `codebuddy` provider, and
 * refresh the model catalog from the upstream once credentials allow it.
 * The static fallback catalog serves from the first moment, so an offline
 * upstream never leaves the provider empty.
 */
export function apply(ctx: Context, rawConfig: Config): void {
  const config = unwrapConfig(rawConfig)
  const client = new CodeBuddyUpstreamClient()
  const accountStore = new AccountStore()
  const store = new CodeBuddyCredentialStore({
    ...config.authFile === undefined ? {} : { cliPath: config.authFile },
    refresh: credential => client.refreshToken(credential),
    accountStore,
  })
  const catalog = new CodeBuddyCatalog()
  const shim = createCodeBuddyShim({ store, client, catalog, logger: ctx.logger })
  // Per-model local context caps live beside the account store under `$DSH_HOME`,
  // not in the settings document: they are a live-read narrowing the adapter
  // applies per `getModels()` call, and the settings schema has no array-of-object
  // field that could carry them without exposing them to the generated form.
  const contextWindowStore = new CodeBuddyContextWindowStore()
  /**
   * Rebuild the provider snapshot so a fresh cap reaches the picker and the
   * compaction thresholds without waiting for a restart. Assigned once the
   * shim holds its port (the adapter cannot exist before that).
   */
  let refreshProvider: (() => void) | undefined
  // The authoritative configuration read. The settings document is the source
  // of truth once it exists, so read the live section on every call rather than
  // keeping the value DSH passed at startup: a live edit would otherwise keep
  // serving the startup snapshot until the host restarts.
  const readLiveConfig = (): Config => {
    const settings = ctx.get('settings')
    if (settings === undefined) return config
    const namespace = settingsCompatNamespace(ctx)
    const descriptor = settings.describe().find(entry => String(entry.ns) === namespace)
    if (descriptor === undefined) return config
    return unwrapConfig(descriptor.value)
  }
  let current = (): Config => readLiveConfig()
  const enabledModels = (): readonly string[] | undefined => current().enabledModels

/**
 * `contextWindow` values from the `modelOverrides` config, flattened for the
 * adapter. Read live for the same reason as {@link enabledModels}.
 */
const modelContextOverrides = (): Readonly<Record<string, number>> | undefined => {
  const overrides = current().modelOverrides
  if (overrides === undefined) return undefined
  const caps: Record<string, number> = {}
  for (const [model, value] of Object.entries(overrides)) {
    const cap = value?.contextWindow
    if (cap !== undefined && Number.isSafeInteger(cap) && cap > 0) caps[model] = cap
  }
  return Object.keys(caps).length === 0 ? undefined : caps
}

  /**
   * Persist a model selection into this plugin's settings section.
   *
   * The settings service is resolved per call rather than captured, matching
   * how the adapter resolves `attachments`: a headless profile has no settings
   * provider at all, and the card must be told the selection is not writable
   * rather than silently dropping it.
   */
  const setEnabledModels = async (ids: readonly string[]): Promise<boolean> => {
    const settings = ctx.get('settings')
    if (settings === undefined) return false
    await settings.update(settingsCompatNamespace(ctx), { enabledModels: [...ids] })
    return true
  }

  /**
   * Whether the composer dock row shows on a foreign provider.
   *
   * Absent means "show it": an untouched install keeps the row, so the provider
   * and model name stay visible without anyone opting in (#6 asked for this as a
   * switch rather than a silent behaviour change).
   */
  const showDockOnOtherProviders = (): boolean | undefined => current().showDockOnOtherProviders

  const setShowDockOnOtherProviders = async (value: boolean): Promise<boolean> => {
    const settings = ctx.get('settings')
    if (settings === undefined) return false
    await settings.update(settingsCompatNamespace(ctx), { showDockOnOtherProviders: value })
    return true
  }

  /**
   * Which pieces the composer line renders.
   *
   * Absent means "the schema default" (`credit` + `provider`), which is what a
   * document written before this option existed should look like — not an empty
   * row. A stored empty array is returned as-is: that is a deliberate "show
   * nothing", and collapsing it to the default would silently override a choice
   * the operator made.
   */
  const dockSegments = (): readonly DockSegment[] | undefined => current().dockSegments

  const setDockSegments = async (value: readonly DockSegment[]): Promise<boolean> => {
    const settings = ctx.get('settings')
    if (settings === undefined) return false
    // Persist in render order regardless of the order the caller ticked them, so
    // the stored document and the rendered line cannot disagree.
    const ordered = DOCK_SEGMENTS.filter(segment => value.includes(segment))
    await settings.update(settingsCompatNamespace(ctx), { dockSegments: ordered })
    return true
  }

  /**
   * Which built-in entry points render.
   *
   * `sidebarPanel` and `pluginsConfig` are read from the stored preference and
   * default to `true`, so a settings document written before these switches
   * existed keeps showing every surface. `settingsSection` is always `true`: it
   * is the row that can re-enable the others, so it is never off.
   *
   * The client reads this through the host route rather than the settings
   * document because the client bundle has no settings access of its own.
   */
  const entrySwitches = (): CodeBuddyEntrySwitches => {
    const stored = current()
    return {
      // Not stored, deliberately: this row is the only surface that can turn the
      // others back on, so it is never off. See `CodeBuddyEntrySwitches`.
      settingsSection: true,
      sidebarPanel: stored.showSidebarPanel !== false,
      pluginsConfig: stored.showPluginsConfig !== false,
    }
  }

  const setEntrySwitches = async (patch: Partial<CodeBuddyEntrySwitches>): Promise<boolean> => {
    const settings = ctx.get('settings')
    if (settings === undefined) return false
    // Map the client-facing names onto their schema fields; only the keys the
    // caller actually sent are written, so one switch never resets another.
    // `settingsSection` is intentionally absent: the settings row hosts the only
    // recovery path, so the host refuses to store it as off. The route rejects
    // such a request explicitly rather than dropping the field silently.
    const update: Record<string, boolean> = {}
    if (patch.sidebarPanel !== undefined) update['showSidebarPanel'] = patch.sidebarPanel
    if (patch.pluginsConfig !== undefined) update['showPluginsConfig'] = patch.pluginsConfig
    if (Object.keys(update).length === 0) return false
    await settings.update(settingsCompatNamespace(ctx), update)
    return true
  }

  // Same-origin status route backing the Plugin-configuration card; the
  // webServer service is optional (a headless profile serves no browser).
  const autoCheckIn = (): CodeBuddyAutoCheckIn => {
    const stored = current()
    return { enabled: stored.autoCheckIn === true, time: stored.autoCheckInTime ?? '09:00' }
  }

  /**
   * Persist one optional field of the auto-check-in preference.
   *
   * Writing only the fields the caller sent keeps a toggle from resetting the
   * time and a time edit from turning the schedule on. An invalid time is
   * refused here as well as at the route, because the settings document can be
   * edited outside the card.
   */
  const setAutoCheckIn = async (patch: CodeBuddyAutoCheckInPatch): Promise<boolean> => {
    const settings = ctx.get('settings')
    if (settings === undefined) return false
    if (patch.time !== undefined && !/^([01]\d|2[0-3]):[0-5]\d$/u.test(patch.time)) return false
    const update: Record<string, unknown> = {}
    if (patch.enabled !== undefined) update['autoCheckIn'] = patch.enabled
    if (patch.time !== undefined) update['autoCheckInTime'] = patch.time
    if (Object.keys(update).length === 0) return false
    await settings.update(settingsCompatNamespace(ctx), update)
    return true
  }

  /**
   * Fetch the upstream model roster once, coalescing concurrent callers.
   *
   * The response replaces the catalog, flips `catalog.loaded`, and refreshes the
   * adapter snapshot. A failure leaves the catalog unloaded: the card then hides
   * the model section instead of offering the built-in fallback roster, and the
   * next status read retries here.
   */
  let refreshingModels: Promise<void> | undefined
  const refreshModelsNow = (): Promise<void> => {
    if (refreshingModels !== undefined) return refreshingModels
    refreshingModels = (async () => {
      try {
        const credential = await store.current()
        if (credential === undefined) return
        const models = await client.fetchModels(credential)
        catalog.set([...models])
        refreshProvider?.()
      } catch (error: unknown) {
        ctx.logger.warn(
          'dsh-codebuddy-cli: model catalog unavailable; the model section stays hidden until a later refresh succeeds',
          error,
        )
      } finally {
        refreshingModels = undefined
      }
    })()
    return refreshingModels
  }

  ctx.inject(['webServer'], webCtx => registerCodeBuddyStatusRoute(webCtx, {
    store,
    client,
    models: () => catalog.current(),
    // The card hides the roster until an upstream answer replaces the built-in
    // list; the status read also retries that fetch, so a transient failure
    // recovers without a restart (issue #18).
    modelsLoaded: () => catalog.loaded,
    refreshModels: refreshModelsNow,
    enabledModels,
    setEnabledModels,
    showDockOnOtherProviders,
    setShowDockOnOtherProviders,
    dockSegments,
    setDockSegments,
    // Read live: the adapter's `getModels` is the surface both the picker and
    // the compaction thresholds go through, so a stored cap applies on the next
    // read without re-registering anything.
    contextWindows: () => contextWindowStore.get(),
    contextWindowOverrides: modelContextOverrides,
    setContextWindow: async (model, window) => {
      const limits = await contextWindowStore.set(model, window)
      refreshProvider?.()
      return limits
    },
    entrySwitches,
    setEntrySwitches,
    autoCheckIn,
    setAutoCheckIn,
    settingsWritable: () => ctx.get('settings') !== undefined,
    checkIn: credential => client.checkIn(credential),
    refreshToken: credential => client.refreshToken(credential),
    fetchUsage: credential => client.fetchUsage(credential),
    accountStore,
    loginStart: identity => startOAuthLogin(identity),
    loginPoll: (state, identity) => pollOAuthLogin(state, identity),
    resolveIdentity: () => ensureClientIdentity(),
  }))

  // The settings section keeps the configured auth-file path live across edits.
  // DSH 0.2.1 derives forms from the volatile Config above and removed both
  // older installers, so the plugin only declares its custom-page policy here.
  // Without a settings service the plugin still serves its models; it simply has
  // no user-editable section.
  installSettingsSectionCompat(ctx, CODEBUDDY_SETTINGS_NS, () => {
    // A live edit lands in the settings document with only the namespace in the
    // event payload, so re-read the section rather than trusting a pushed value.
    const next = current().authFile
    store.setCliPath(next)
  })

  let stopped = false
  ctx.effect(() => () => {
    stopped = true
    void shim.close()
    void clearHostHeartbeat()
  })

  /**
   * One-minute scheduler tick for the daily auto check-in.
   *
   * A minute is fine-grained enough for a wall-clock preference and cheap
   * enough to leave running: the tick is a config read that returns immediately
   * unless the day guard says "not yet". The day guard lives in memory, so a
   * launch after the configured time catches up, while a failing upstream is
   * not retried every minute all day.
   */
  let lastAutoCheckInDate: string | undefined
  let autoCheckInBusy = false
  const runScheduledCheckIn = async (): Promise<void> => {
    if (stopped || autoCheckInBusy) return
    const preference = autoCheckIn()
    if (!isAutoCheckInDue(preference, new Date(), lastAutoCheckInDate)) return
    lastAutoCheckInDate = localDateKey()
    autoCheckInBusy = true
    try {
      const run = await runAutoCheckIn({ accountStore, checkIn: credential => client.checkIn(credential) })
      if (run.attempted > 0) {
        ctx.logger.info(
          'dsh-codebuddy-cli: scheduled check-in:'
          + ` ${run.ok} new, ${run.already} already, ${run.failed} failed, ${run.skipped} skipped`,
        )
      }
    } catch (error: unknown) {
      ctx.logger.warn('dsh-codebuddy-cli: scheduled check-in failed', error)
    } finally {
      autoCheckInBusy = false
    }
  }
  const autoCheckInTimer = setInterval(() => { void runScheduledCheckIn() }, 60_000)
  ctx.effect(() => () => { clearInterval(autoCheckInTimer) })
  void runScheduledCheckIn()

  void shim.ready
    .then(() => {
      if (stopped) return

      try {
        // Constructed only once the listener holds a port: the provider's
        // models read the shim origin at construction time.
        const codebuddy = createCodeBuddyAdapter({
          shim,
          store,
          catalog,
          enabledModels,
          contextWindows: () => contextWindowStore.get(),
          modelOverrides: modelContextOverrides,
          resolveAttachments: () => ctx.get('attachments'),
        })
        refreshProvider = codebuddy.invalidate

        let releaseAdapter: (() => void) | undefined
        let releaseDirectory: (() => void) | undefined
        try {
          releaseAdapter = ctx.llm.registerAdapter([CODEBUDDY_PROVIDER], codebuddy.adapter)
          releaseDirectory = ctx.llm.registerConfigurableProviders([{
            provider: CODEBUDDY_PROVIDER,
            displayName: 'CodeBuddy',
            // Must be the resolved namespace, not the constant: with managed
            // forms the provider stores this family's config under the Loader
            // entry id (`llm-codebuddy-cli`). Declaring the legacy constant here
            // pointed the Models page at a section the writes never touch, so a
            // saved selection read back as unset.
            settingsNs: settingsCompatNamespace(ctx),
            settingsPath: [],
            declared: false,
          }])
        } finally {
          if (releaseAdapter === undefined || releaseDirectory === undefined) {
            // Registration threw; release whichever half landed.
            releaseAdapter?.()
            releaseDirectory?.()
          }
        }
        try {
          ctx.effect(() => () => {
            releaseAdapter?.()
            releaseDirectory?.()
          })
        } catch {
          // The plugin was disposed during registration; release immediately —
          // the plugin-level disposer already closed the shim.
          releaseAdapter?.()
          releaseDirectory?.()
        }

        // The host bundle is live: write a heartbeat so the status CLI can
        // report host health without a browser. Cleared on disposal; a stale
        // heartbeat after a crash is detected by PID in the reader.
        void writeHostHeartbeat()
      } catch (error: unknown) {
        ctx.logger.error('dsh-codebuddy-cli: provider registration failed', error)
        return
      }

      void (async () => {
        if (stopped) return
        await refreshModelsNow()
      })()
    })
    .catch((error: unknown) => {
      ctx.logger.error('dsh-codebuddy-cli: loopback endpoint failed to start; provider not registered', error)
    })

  // Load the caps once, then rebuild the snapshot so the very first picker read
  // after a restart already carries them. A missing document is normal (no caps
  // were ever stored) and `load()` treats it as an empty set.
  void contextWindowStore.load()
    .then(() => refreshProvider?.())
    .catch((error: unknown) => {
      ctx.logger.warn('dsh-codebuddy-cli: stored context lengths unreadable; serving the upstream lengths', error)
    })
}
