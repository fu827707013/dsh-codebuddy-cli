/**
 * Same-origin status route for the CodeBuddy plugin card: sign-in state,
 * token expiry, and remaining credit, fetched by the browser half. The route
 * answers loopback browser requests only and never carries token material.
 *
 * @module dsh-codebuddy-cli/web-status
 */

import type { IncomingMessage, ServerResponse } from 'node:http'
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-host-webserver'
import { CodeBuddyCredentialStore } from './auth.ts'
import type { CodeBuddyUpstreamClient } from './upstream.ts'
import type { AccountStore, AccountSummary } from './account-store.ts'
import type { CodeBuddyClientIdentity } from './client-identity.ts'
import { normalizeCredits } from './upstream.ts'
import { regionOf } from './upstream.ts'
import { filterEnabledModels } from './catalog.ts'
import type { CodeBuddyCatalogMeta, CodeBuddyModelInfo } from './catalog.ts'
import { hostIsLoopback, originIsLoopback } from './loopback.ts'
import { DOCK_SEGMENTS } from './index.ts'
import type { DockSegment } from './index.ts'
import { generateAccountId } from './oauth.ts'
import { CODEBUDDY_PROVIDER_ID } from './status-paths.ts'
import type { TraeAccountIntegration } from './trae-integration.ts'
import {
  CODEBUDDY_AUTO_CHECK_IN_PATH,
  CODEBUDDY_CATALOG_REFRESH_PATH,
  CODEBUDDY_CHECKIN_PATH,
  CODEBUDDY_DOCK_PREFERENCE_PATH,
  CODEBUDDY_MODELS_PATH,
  CODEBUDDY_STATUS_PATH,
  CODEBUDDY_LOGIN_START_PATH,
  CODEBUDDY_LOGIN_POLL_PATH,
  CODEBUDDY_SWITCH_ACCOUNT_PATH,
  CODEBUDDY_DELETE_ACCOUNT_PATH,
  CODEBUDDY_CREDIT_STATS_PATH,
  CODEBUDDY_IMPORT_ACCOUNT_PATH,
  CODEBUDDY_ENTRY_SWITCHES_PATH,
  DEFAULT_ENTRY_SWITCHES,
} from './status-paths.ts'
import type {
  CodeBuddyCatalogRefreshResult,
  CodeBuddyCatalogSource,
  CodeBuddyAutoCheckIn,
  CodeBuddyAutoCheckInPatch,
  CodeBuddyCheckInOutcome,
  CodeBuddyCheckInRequest,
  CodeBuddyWebAccount,
  CodeBuddyWebCredits,
  CodeBuddyWebModelBadge,
  CodeBuddyWebModelChoice,
  CodeBuddyWebModelSelection,
  CodeBuddyWebRateMap,
  CodeBuddyWebStatus,
  CodeBuddyLoginStartResult,
  CodeBuddyLoginPollResult,
  CodeBuddyCreditStats,
  CodeBuddyWebUsageAccount,
  CodeBuddyWebUsageDaily,
  CodeBuddyWebUsageRow,
  CodeBuddyImportAccountResult,
  CodeBuddyEntrySwitches,
} from './status-paths.ts'

export {
  CODEBUDDY_CATALOG_REFRESH_PATH,
  CODEBUDDY_MODELS_PATH,
  CODEBUDDY_STATUS_PATH,
  CODEBUDDY_CHECKIN_PATH,
  CODEBUDDY_LOGIN_START_PATH,
  CODEBUDDY_LOGIN_POLL_PATH,
  CODEBUDDY_SWITCH_ACCOUNT_PATH,
  CODEBUDDY_DELETE_ACCOUNT_PATH,
  CODEBUDDY_CREDIT_STATS_PATH,
  CODEBUDDY_IMPORT_ACCOUNT_PATH,
  CODEBUDDY_ENTRY_SWITCHES_PATH,
} from './status-paths.ts'
export type {
  CodeBuddyWebStatus,
  CodeBuddyCheckInOutcome,
  CodeBuddyLoginStartResult,
  CodeBuddyLoginPollResult,
  CodeBuddyCreditStats,
} from './status-paths.ts'

/** Constructor dependencies. */
export interface CodeBuddyStatusRouteOptions {
  store: CodeBuddyCredentialStore
  /**
   * Upstream calls the routes forward. `fetchModels` is optional so the
   * existing credit-only wiring keeps working; the import route requires it
   * and answers 501 without it, rather than storing an unprobed credential.
   */
  client: Pick<CodeBuddyUpstreamClient, 'fetchCredits'> & Partial<Pick<CodeBuddyUpstreamClient, 'fetchModels'>>
  /** Official-usage fetch for credit statistics (optional; absent disables the panel). */
  fetchUsage?: (credential: import('./auth.ts').CodeBuddyCredential) => Promise<import('./upstream.ts').CodeBuddyUsageStats>
  /** Resolve the current model catalog for free/badge display. */
  models: () => readonly CodeBuddyModelInfo[]
  /**
   * Where the current catalog came from, and when upstream last answered.
   * Absent on a host that predates catalog provenance; the status document then
   * omits the fields rather than claiming an origin it does not know.
   */
  catalogMeta?: () => CodeBuddyCatalogMeta
  /**
   * Trigger one immediate catalog refresh (the card's manual button). Absent
   * disables the route; the status document still reports the current catalog.
   */
  refreshCatalog?: () => Promise<CodeBuddyCatalogRefreshResult>
  /** Read the stored enabled-model allowlist; undefined means no restriction. */
  enabledModels?: () => readonly string[] | undefined
  /**
   * Persist a new allowlist. Resolves false when no settings provider is
   * attached, which the card renders as a read-only selection.
   */
  setEnabledModels?: (ids: readonly string[]) => Promise<boolean>
  /**
   * Read the composer-dock visibility preference for foreign providers.
   * Undefined means "keep showing it", matching an untouched install.
   */
  showDockOnOtherProviders?: () => boolean | undefined
  /** Persist the dock visibility preference; false when no settings provider is attached. */
  setShowDockOnOtherProviders?: (value: boolean) => Promise<boolean>
  /**
   * Read which pieces the composer line renders. Undefined means "the schema
   * default" (`credit` + `provider`), which is what a document written before
   * this option existed should look like.
   */
  dockSegments?: () => readonly DockSegment[] | undefined
  /** Persist the dock segments; false when no settings provider is attached. */
  setDockSegments?: (value: readonly DockSegment[]) => Promise<boolean>
  /**
   * Read which built-in entry points render.
   *
   * The client half needs this before it registers anything: a disabled entry
   * must not be registered at all, because a hidden-but-registered sidebar row
   * still occupies the host's list. Absent means "all three on", matching an
   * install that predates the switches.
   */
  entrySwitches?: () => CodeBuddyEntrySwitches
  /** Persist entry switches; false when no settings provider is attached. */
  setEntrySwitches?: (value: Partial<CodeBuddyEntrySwitches>) => Promise<boolean>
  /** Whether a settings provider is attached and could accept a write. */
  settingsWritable?: () => boolean
  /**
   * Forward the daily check-in to the upstream. When absent the check-in
   * route answers 501, which the card renders as unavailable.
   */
  checkIn?: (credential: import('./auth.ts').CodeBuddyCredential) => Promise<CodeBuddyCheckInOutcome>
  /** Refresh a specific account credential (targeted check-in with an expired token). */
  refreshToken?: (credential: import('./auth.ts').CodeBuddyCredential) => Promise<import('./upstream.ts').CodeBuddyRefreshOutcome>
  /** Multi-account store; when present, the card shows the account panel. */
  accountStore?: AccountStore
  /** Start an OAuth login, returning an authUrl and state. */
  loginStart?: (identity: CodeBuddyClientIdentity) => Promise<{ authUrl: string; state: string }>
  /** Poll an OAuth login once; returns the account when done, undefined when pending. */
  loginPoll?: (state: string, identity: CodeBuddyClientIdentity) => Promise<import('./oauth.ts').OAuthLoginResult | undefined>
  /** Resolve the current client identity for OAuth headers. */
  resolveIdentity?: () => Promise<CodeBuddyClientIdentity>
  /** TRAE accounts, model routing, check-in and statistics. */
  trae?: TraeAccountIntegration
  /** Notify account-aware providers after an account changes state. */
  accountChanged?: () => Promise<void>
  /** Read the persisted daily auto-check-in preference. */
  autoCheckIn?: () => CodeBuddyAutoCheckIn | undefined
  /** Persist an auto-check-in patch; false when no settings provider is attached. */
  setAutoCheckIn?: (value: CodeBuddyAutoCheckInPatch) => Promise<boolean>
  /** Whether the active catalog has actually loaded (false for a cold scoped account). */
  modelsLoaded?: () => boolean
}

/**
 * Refresh the catalog after an account change without letting a catalog
 * failure turn a successful account operation into an error.
 */
async function refreshModelsAfterAccountChange(deps: CodeBuddyStatusRouteOptions): Promise<void> {
  try {
    await deps.refreshCatalog?.()
  } catch {
    // The model refresh is best-effort; account state is already committed.
  }
  try {
    await deps.accountChanged?.()
  } catch {
    // Provider-specific account caches refresh best-effort as well.
  }
}

/** Largest enabled-model write the route accepts (bounds an untrusted body). */
const MODELS_BODY_LIMIT = 64 * 1024

/**
 * The 400 answer for a malformed dock-preference body.
 *
 * Both fields are optional but at least one is required, so the message names
 * the shape rather than either field alone.
 */
const EXPECTED_DOCK_PREFERENCE =
  'expected {"showDockOnOtherProviders"?: boolean, "dockSegments"?: ("credit"|"provider"|"model"|"rate")[]}'

/** Redact token-like content before it crosses to the browser. */
function safeMessage(error: unknown): string {
  return (error instanceof Error ? error.message : String(error))
    .replace(/\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/gu, '[redacted token]')
    .replace(/(\b(?:code|token|refresh_token|access_token)=)[^&\s]+/giu, '$1[redacted]')
    .slice(0, 500)
}

function json(res: ServerResponse, status: number, body: unknown): void {
  const payload = JSON.stringify(body)
  res.writeHead(status, { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(payload) })
  res.end(payload)
}

/** Local calendar date as `YYYY-MM-DD` (used to decide "checked in today"). */
function localDateKey(now = new Date()): string {
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}

/** Whether a stored check-in record means "already checked in today". */
function checkedInToday(record: AccountSummary['lastCheckIn'], today: string): boolean {
  return record !== undefined
    && record.date === today
    && (record.result === 'ok' || record.result === 'already')
}

/**
 * The request must be addressed to the loopback interface, and a
 * browser-attached Origin must be loopback too. The Host check drops
 * DNS-rebinding pages (their Host is the attacker's domain, not loopback);
 * the card's same-origin fetches carry no Origin and pass on Host alone.
 */
function loopbackRequest(req: IncomingMessage): boolean {
  return hostIsLoopback(req.headers.host) && originIsLoopback(req.headers.origin)
}

/**
 * The composer dock polls the status route alongside the card's own polling,
 * and a live billing upstream call per poll would multiply the CodeBuddy
 * billing endpoint's traffic for no user-visible gain (credit figures move
 * only when the user spends). A short TTL collapses concurrent and
 * back-to-back document builds into one upstream call.
 */
const CREDITS_CACHE_TTL_MS = 30_000

/** Max-age memo of one billing answer, keyed by nothing (one credential per process). */
export interface CreditsCacheEntry {
  at: number
  credits: CodeBuddyWebCredits
  /** Credential identity the cached answer belongs to. */
  key?: string
}

/** Cache key so a switched or scoped account never reuses another balance. */
function credentialKey(credential: import('./auth.ts').CodeBuddyCredential): string {
  return `${credential.domain}\u0000${credential.uid}\u0000${credential.accessToken}`
}

/**
 * Build the whole-catalog rate/name maps for the composer dock, or undefined
 * when the catalog is empty. Every served model appears (not only promo rows):
 * the dock resolves the multiplier of whatever model the session currently
 * has selected.
 */
function rateMapOf(models: readonly CodeBuddyModelInfo[]): CodeBuddyWebRateMap | undefined {
  if (models.length === 0) return undefined
  const rates: Record<string, string> = {}
  const names: Record<string, string> = {}
  for (const model of models) {
    names[model.id] = model.name
    const rate = normalizeCredits(model.billing?.credits)
    if (rate !== undefined) rates[model.id] = rate
  }
  return { rates, names }
}

/**
 * Build the card's checkbox list: every served model with the offered state the
 * Host actually applies.
 *
 * `restricted` reports whether the stored selection narrows anything, computed
 * the same way the adapter's filter decides it, so the card and the picker can
 * never disagree about what is offered.
 *
 * The static fallback catalog is treated as a placeholder: a saved selection
 * must not be judged against a roster that may be months out of date, or a
 * perfectly current selection would look stale (and an old one would look like
 * "nothing matched"). In that state every fallback row is offered and the
 * caller marks the catalog as fallback in the status document.
 *
 * @param models - the full catalog.
 * @param enabled - the stored allowlist, or undefined when none is stored.
 * @param writable - whether a settings provider could accept a write.
 * @param catalogSource - where `models` came from; the fallback is advisory.
 * @returns the selection block, or undefined for an empty catalog.
 */
function selectionOf(
  models: readonly CodeBuddyModelInfo[],
  enabled: readonly string[] | undefined,
  writable: boolean,
  catalogSource: CodeBuddyCatalogSource = 'upstream',
): CodeBuddyWebModelSelection | undefined {
  if (models.length === 0) return undefined
  const offered = new Set(
    (catalogSource === 'fallback' ? models : filterEnabledModels(models, enabled))
      .map(model => model.id),
  )
  const choices: readonly CodeBuddyWebModelChoice[] = models.map(model => {
    const rate = normalizeCredits(model.billing?.credits)
    return {
      id: model.id,
      name: model.name,
      enabled: offered.has(model.id),
      ...model.billing?.free === true ? { free: true as const } : {},
      ...model.billing?.badges !== undefined && model.billing.badges.length > 0 ? { badges: model.billing.badges } : {},
      ...rate === undefined ? {} : { credits: rate },
    }
  })
  // Only an upstream roster can say a saved id is retired. Against the fallback
  // the same id may simply have been added upstream after this package shipped.
  const catalogIds = new Set(models.map(model => model.id))
  const staleIds = catalogSource === 'fallback' || enabled === undefined
    ? []
    : [...new Set(enabled)].filter(id => !catalogIds.has(id))
  return {
    choices,
    restricted: offered.size < models.length,
    writable,
    ...staleIds.length === 0 ? {} : { staleIds },
  }
}

/**
 * Assemble the card's status document. Sign-in state is read-only; credit is
 * a live billing answer whose failure degrades to `creditsError` rather than
 * failing the whole document, memoized briefly so the card and the composer
 * dock's polling share one upstream call per TTL window.
 */
export async function codeBuddyWebStatus(
  deps: CodeBuddyStatusRouteOptions,
  creditsCache?: { entry?: CreditsCacheEntry },
): Promise<CodeBuddyWebStatus> {
  if (deps.trae !== undefined && deps.accountStore !== undefined) {
    const document = await deps.accountStore.read()
    const active = document.activeId === undefined ? undefined : document.accounts[document.activeId]
    if (active?.provider === 'trae') return deps.trae.status()
  }
  const authStatus = await deps.store.status()
  if (authStatus.state !== 'signed-in') return { status: 'signed-out' }
  const status: CodeBuddyWebStatus = {
    status: 'signed-in',
    ...authStatus.nickname === undefined ? {} : { nickname: authStatus.nickname },
    ...authStatus.domain === undefined || authStatus.domain === '' ? {} : { domain: authStatus.domain },
    ...authStatus.source === undefined ? {} : { source: authStatus.source },
    ...authStatus.expiresAtMs === undefined ? {} : { expiresAt: authStatus.expiresAtMs },
    ...deps.modelsLoaded?.() === false ? { modelsUnavailable: true as const } : {},
  }
  // Model billing facts ride the signed-in document so the card can show which
  // models are free or on a promo, without touching the Models picker. The
  // rate is normalized here (not in the card) so both halves agree on one
  // display form; the card additionally localizes it.
  const models = deps.models()
  const modelsField: readonly CodeBuddyWebModelBadge[] = models
    .filter(model => model.billing?.free === true || (model.billing?.badges?.length ?? 0) > 0)
    .map(model => {
      const rate = normalizeCredits(model.billing?.credits)
      return {
        id: model.id,
        name: model.name,
        ...model.billing?.free === true ? { free: true as const } : {},
        ...model.billing?.badges !== undefined && model.billing.badges.length > 0 ? { badges: model.billing.badges } : {},
        ...rate === undefined ? {} : { credits: rate },
      }
    })
  const statusWithModels: CodeBuddyWebStatus = modelsField.length > 0
    ? { ...status, models: modelsField }
    : status
  // The dock's catalog map rides the signed-in document too; an empty catalog
  // omits it rather than shipping two empty objects.
  const catalog = rateMapOf(models)
  const statusWithRates: CodeBuddyWebStatus = catalog === undefined
    ? statusWithModels
    : { ...statusWithModels, catalog }
  // The checkbox list rides the same document, so opening the card needs one
  // round trip for account, credit, and the model selection together.
  const meta = deps.catalogMeta?.()
  const selection = selectionOf(
    models,
    deps.enabledModels?.(),
    deps.settingsWritable?.() ?? false,
    meta?.source,
  )
  const statusWithSelection: CodeBuddyWebStatus = selection === undefined
    ? statusWithRates
    : { ...statusWithRates, selection }
  // Catalog provenance rides the document even when the roster is empty: the
  // card needs to say "the static fallback is serving" before it can show any
  // rows at all, and a fallback reaches here with models.
  const statusWithCatalog: CodeBuddyWebStatus = meta === undefined
    ? statusWithSelection
    : {
        ...statusWithSelection,
        catalogSource: meta.source,
        ...meta.fetchedAt === undefined ? {} : { catalogFetchedAt: meta.fetchedAt },
      }
  try {
    const credential = await deps.store.current()
    if (credential !== undefined) {
      const key = credentialKey(credential)
      const cached = creditsCache?.entry
      if (cached !== undefined && cached.key === key && Date.now() - cached.at < CREDITS_CACHE_TTL_MS) {
        return { ...statusWithCatalog, credits: cached.credits }
      }
      const credits = await deps.client.fetchCredits(credential)
      if (creditsCache !== undefined) creditsCache.entry = { at: Date.now(), credits, key }
      return { ...statusWithCatalog, credits }
    }
  } catch (error: unknown) {
    return { ...statusWithCatalog, creditsError: safeMessage(error) }
  }
  return statusWithCatalog
}

/** Convert an AccountSummary to the web-facing shape. */
function toWebAccount(summary: AccountSummary): CodeBuddyWebAccount {
  const account: CodeBuddyWebAccount = {
    ...summary.provider !== undefined ? { provider: summary.provider } : {},
    id: summary.id,
    uid: summary.uid,
    domain: summary.domain,
    expiresAtMs: summary.expiresAtMs,
    active: summary.active,
  }
  if (summary.nickname !== undefined) account.nickname = summary.nickname
  if (summary.enterpriseId !== undefined) account.enterpriseId = summary.enterpriseId
  return account
}

/**
 * Inject stored accounts into a status document, whether signed-in or
 * signed-out. Each stored account carries its own credit resources (fetched
 * from the upstream, TTL-cached) and a refresh timestamp, so the card's
 * per-account cards render package bars and expiry without a second round
 * trip. When no account store is attached, the field is omitted entirely.
 */
export async function withAccounts(
  deps: CodeBuddyStatusRouteOptions,
  status: CodeBuddyWebStatus,
): Promise<CodeBuddyWebStatus> {
  // The dock preference is a plain configuration read, so it is attached before
  // any early return below — the dock needs it while signed out, and on a
  // host with no account store the function returns the document untouched.
  const withDockPreference = (document: CodeBuddyWebStatus): CodeBuddyWebStatus => {
    if (document.status === 'error') return document
    const preference = deps.showDockOnOtherProviders?.()
    const segments = deps.dockSegments?.()
    const autoCheckIn = deps.autoCheckIn?.()
    const writable = deps.settingsWritable?.() ?? false
    const additions: Record<string, unknown> = {}
    if (preference !== undefined) {
      additions.showDockOnOtherProviders = preference
      additions.showDockOnOtherProvidersWritable = deps.setShowDockOnOtherProviders !== undefined && writable
    }
    if (segments !== undefined) {
      additions.dockSegments = [...segments]
      additions.dockSegmentsWritable = deps.setDockSegments !== undefined && writable
    }
    if (autoCheckIn !== undefined) {
      additions.autoCheckIn = autoCheckIn
      additions.autoCheckInWritable = deps.setAutoCheckIn !== undefined && writable
    }
    if (Object.keys(additions).length === 0) return document
    return { ...document, ...additions } as CodeBuddyWebStatus
  }
  status = withDockPreference(status)
  if (deps.accountStore === undefined) return status
  // The error branch carries no account fields in its shape; only the
  // signed-in / signed-out document kinds carry the optional `accounts`.
  if (status.status === 'error') return status
  try {
    const summaries = await deps.accountStore.summaries()
    const today = localDateKey()
    const accounts = await Promise.all(summaries.map(async (summary) => {
      if (summary.provider === 'trae' && deps.trae !== undefined) {
        return deps.trae.webAccount(summary)
      }
      const account = toWebAccount(summary)
      const accountWithCheckIn: CodeBuddyWebAccount = summary.lastCheckIn === undefined
        ? account
        : { ...account, checkedInToday: checkedInToday(summary.lastCheckIn, today) }
      const credential = await deps.accountStore!.credentialFor(summary.id)
      if (credential === undefined) return accountWithCheckIn
      const cached = accountCreditsCache.get(summary.id)
      if (cached !== undefined && Date.now() - cached.at < ACCOUNT_CREDIT_TTL_MS) {
        return { ...accountWithCheckIn, ...cached.payload }
      }
      const startedAt = Date.now()
      try {
        const credits = await deps.client.fetchCredits(credential)
        const payload = {
          credits,
          creditUpdatedAtMs: startedAt,
        }
        accountCreditsCache.set(summary.id, { at: startedAt, payload })
        return { ...accountWithCheckIn, ...payload }
      } catch (error: unknown) {
        const payload = { creditError: safeMessage(error) }
        accountCreditsCache.set(summary.id, { at: startedAt, payload })
        return { ...accountWithCheckIn, ...payload }
      }
    }))
    if (status.status === 'signed-in') return { ...status, accounts }
    return { status: 'signed-out', accounts }
  } catch {
    return status
  }
}

/** Per-account credit answers, so concurrent polls share one upstream call. */
const accountCreditsCache = new Map<string, { at: number; payload: Record<string, unknown> }>()
/** TTL for per-account credit answers within one process. */
const ACCOUNT_CREDIT_TTL_MS = 30_000

/** The status route's request handler, extracted so tests can mount it on a bare server. */
export function codeBuddyStatusHandler(
  deps: CodeBuddyStatusRouteOptions,
  creditsCache?: { entry?: CreditsCacheEntry },
): (req: IncomingMessage, res: ServerResponse) => Promise<void> {
  const modelCatalogs = new Map<string, { at: number; models: readonly CodeBuddyModelInfo[] }>()
  return async (req, res) => {
    if (req.method !== 'GET') {
      json(res, 405, { error: 'method not allowed' })
      return
    }
    if (!loopbackRequest(req)) {
      json(res, 403, { error: 'request-not-trusted' })
      return
    }
    try {
      const query = new URL(req.url ?? CODEBUDDY_STATUS_PATH, 'http://localhost').searchParams
      if (query.has('account')) {
        const id = query.get('account') ?? ''
        const account = deps.accountStore === undefined
          ? undefined
          : (await deps.accountStore.read()).accounts[id]
        const provider = query.get('provider') ?? account?.provider ?? CODEBUDDY_PROVIDER_ID
        if (account === undefined || provider !== (account.provider ?? CODEBUDDY_PROVIDER_ID)) {
          json(res, 404, { error: 'model-account-unavailable' })
          return
        }
        if (account.provider === 'trae') {
          if (deps.trae === undefined) {
            json(res, 404, { error: 'model-account-unavailable' })
            return
          }
          json(res, 200, await deps.trae.status(id))
          return
        }
        if (deps.accountStore === undefined) {
          json(res, 404, { error: 'model-account-unavailable' })
          return
        }
        const store = new CodeBuddyCredentialStore({
          accountStore: deps.accountStore,
          accountId: id,
          refresh: credential => deps.refreshToken !== undefined
            ? deps.refreshToken(credential)
            : Promise.reject(new Error('Token refresh unavailable')),
        })
        let cached = modelCatalogs.get(id)
        if ((cached === undefined || Date.now() - cached.at >= 300_000) && deps.client.fetchModels !== undefined) {
          try {
            const fetchedAt = Date.now()
            const models = await deps.client.fetchModels(await store.resolve())
            cached = { at: fetchedAt, models }
            modelCatalogs.set(id, cached)
          } catch {
            // A catalog failure must not hide the balance.
          }
        }
        const { accountStore: _accountStore, ...scoped } = deps
        const status = await codeBuddyWebStatus({
          ...scoped,
          store,
          models: () => cached?.models ?? [],
          modelsLoaded: () => cached !== undefined,
          catalogMeta: () => cached === undefined
            ? { source: 'fallback' }
            : { source: 'upstream', fetchedAt: cached.at },
        }, creditsCache)
        json(res, 200, status)
        return
      }
      const status = await codeBuddyWebStatus(deps, creditsCache)
      json(res, 200, await withAccounts(deps, status))
    } catch (error: unknown) {
      json(res, 500, { error: safeMessage(error) })
    }
  }
}

/** Read a bounded request body; an over-limit body fails the request. */
function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = []
    let size = 0
    req.on('data', (chunk: Buffer) => {
      size += chunk.length
      if (size > MODELS_BODY_LIMIT) {
        reject(new Error('request body too large'))
        req.destroy()
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')))
    req.on('error', reject)
  })
}

/** Parse the check-in body `{id?}`; undefined when the JSON is malformed or not an object. */
async function parseCheckInBody(req: IncomingMessage): Promise<CodeBuddyCheckInRequest | undefined> {
  let body: string
  try {
    body = await readBody(req)
  } catch {
    return undefined
  }
  if (body.trim() === '') return {}
  try {
    const candidate: unknown = JSON.parse(body)
    if (typeof candidate !== 'object' || candidate === null || Array.isArray(candidate)) return undefined
    return candidate as CodeBuddyCheckInRequest
  } catch {
    return undefined
  }
}

/** Refresh a targeted account credential when its token is near/over expiry. */
async function refreshIfNeeded(
  deps: CodeBuddyStatusRouteOptions,
  credential: import('./auth.ts').CodeBuddyCredential,
): Promise<import('./auth.ts').CodeBuddyCredential> {
  const margin = 5 * 60 * 1000
  if (deps.refreshToken === undefined || credential.expiresAtMs > Date.now() + margin) return credential
  const outcome = await deps.refreshToken(credential)
  const refreshed: import('./auth.ts').CodeBuddyCredential = {
    ...credential,
    accessToken: outcome.accessToken,
    ...outcome.refreshToken === undefined ? {} : { refreshToken: outcome.refreshToken },
    expiresAtMs: outcome.expiresInSec !== undefined
      ? Date.now() + outcome.expiresInSec * 1000
      : credential.expiresAtMs,
    ...outcome.domain === undefined || outcome.domain === '' ? {} : { domain: outcome.domain },
  }
  // Persist the refreshed token back into the account slot.
  if (credential.uid !== '' && deps.accountStore !== undefined) {
    const doc = await deps.accountStore.read()
    const id = Object.keys(doc.accounts).find(key => doc.accounts[key]?.uid === credential.uid)
    if (id !== undefined) {
      await deps.accountStore.updateTokens(id, {
        accessToken: refreshed.accessToken,
        ...outcome.refreshToken !== undefined ? { refreshToken: outcome.refreshToken } : {},
        expiresAtMs: refreshed.expiresAtMs,
        ...refreshed.refreshExpiresAtMs !== undefined ? { refreshExpiresAtMs: refreshed.refreshExpiresAtMs } : {},
        ...outcome.domain === undefined || outcome.domain === '' ? {} : { domain: outcome.domain },
      })
    }
  }
  return refreshed
}

/** The currently active account id, or undefined when none is stored/active. */
async function activeAccountId(deps: CodeBuddyStatusRouteOptions): Promise<string | undefined> {
  if (deps.accountStore === undefined) return undefined
  const doc = await deps.accountStore.read()
  return doc.activeId !== undefined && doc.accounts[doc.activeId] !== undefined ? doc.activeId : undefined
}


/**
 * Parse the write body into a clean allowlist, or undefined when the body is
 * not one.
 *
 * Only ids the catalog currently serves survive: the body is untrusted input,
 * and an id the plugin does not serve could never be offered anyway. Duplicates
 * collapse, and order follows the catalog so the stored document reads the same
 * way the card lists it.
 */
function parseEnabledModels(raw: string, models: readonly CodeBuddyModelInfo[]): readonly string[] | undefined {
  let body: unknown
  try {
    body = JSON.parse(raw)
  } catch {
    return undefined
  }
  if (typeof body !== 'object' || body === null) return undefined
  const field = (body as { enabledModels?: unknown }).enabledModels
  if (!Array.isArray(field)) return undefined
  if (!field.every((id): id is string => typeof id === 'string')) return undefined
  const requested = new Set(field)
  return models.filter(model => requested.has(model.id)).map(model => model.id)
}

/**
 * The enabled-model write handler.
 *
 * A state-changing route, so the loopback gate is stricter than the status
 * GET's: an `Origin` that is present must be loopback, which drops cross-site
 * pages. An absent Origin passes — see `checkLoopbackPost` for why the DSH
 * Desktop app never sends one. Content type must be JSON, which drops
 * HTML-form simple requests as well.
 */
export function codeBuddyEnabledModelsHandler(
  deps: CodeBuddyStatusRouteOptions,
): (req: IncomingMessage, res: ServerResponse) => Promise<void> {
  return async (req, res) => {
    if (req.method !== 'POST') {
      json(res, 405, { error: 'method not allowed' })
      return
    }
    if (!hostIsLoopback(req.headers.host) || !originIsLoopback(req.headers.origin)) {
      json(res, 403, { error: 'request-not-trusted' })
      return
    }
    const type = req.headers['content-type']
    if (typeof type !== 'string' || !type.trim().toLowerCase().startsWith('application/json')) {
      json(res, 415, { error: 'content-type must be application/json' })
      return
    }
    try {
      if (deps.trae !== undefined && deps.accountStore !== undefined) {
        const document = await deps.accountStore.read()
        const active = document.activeId === undefined ? undefined : document.accounts[document.activeId]
        if (active?.provider === 'trae') {
          let parsed: unknown
          try {
            parsed = JSON.parse(await readBody(req))
          } catch {
            json(res, 400, { error: 'expected {"enabledModels": string[]}' })
            return
          }
          const ids = (parsed as { enabledModels?: unknown } | null)?.enabledModels
          if (!Array.isArray(ids) || !ids.every((id): id is string => typeof id === 'string')) {
            json(res, 400, { error: 'expected {"enabledModels": string[]}' })
            return
          }
          json(res, 200, { selection: await deps.trae.setModels(ids) })
          return
        }
      }
      const write = deps.setEnabledModels
      if (write === undefined) {
        json(res, 501, { error: 'settings-not-writable' })
        return
      }
      const models = deps.models()
      const ids = parseEnabledModels(await readBody(req), models)
      if (ids === undefined) {
        json(res, 400, { error: 'expected {"enabledModels": string[]}' })
        return
      }
      const stored = await write(ids)
      if (!stored) {
        json(res, 501, { error: 'settings-not-writable' })
        return
      }
      // Answer with the resulting selection so the card re-seeds from the Host
      // rather than assuming its own optimistic state landed.
      json(res, 200, {
        selection: selectionOf(models, ids, true, deps.catalogMeta?.()?.source),
      })
    } catch (error: unknown) {
      json(res, 500, { error: safeMessage(error) })
    }
  }
}

/**
 * The manual catalog refresh handler.
 *
 * POST only, with the same loopback/Origin/JSON gate as the other mutating
 * routes: the request performs an upstream fetch, and the answer tells the card
 * whether this attempt produced a fresh catalog. The body is drained but not
 * interpreted — the route takes no parameters.
 */
export function codeBuddyCatalogRefreshHandler(
  deps: CodeBuddyStatusRouteOptions,
): (req: IncomingMessage, res: ServerResponse) => Promise<void> {
  return async (req, res) => {
    if (req.method !== 'POST') {
      json(res, 405, { error: 'method not allowed' })
      return
    }
    if (!checkLoopbackPost(req, res)) return
    const refresh = deps.refreshCatalog
    if (refresh === undefined) {
      json(res, 501, { error: 'catalog-refresh-unavailable' })
      return
    }
    try {
      // Drain the (empty) body so the connection is not left half-read.
      await readBody(req).catch(() => '')
      const result = await refresh()
      json(res, 200, result.error === undefined
        ? result
        : { ...result, error: safeMessage(result.error) })
    } catch (error: unknown) {
      json(res, 500, { error: safeMessage(error) })
    }
  }
}

/**
 * The composer-dock preference write handler.
 *
 * Same strict gate as the other state-changing routes: POST only, loopback Host
 * and a mandatory loopback `Origin`, JSON content type.
 */
export function codeBuddyDockPreferenceHandler(
  deps: CodeBuddyStatusRouteOptions,
): (req: IncomingMessage, res: ServerResponse) => Promise<void> {
  return async (req, res) => {
    if (req.method !== 'POST') {
      json(res, 405, { error: 'method not allowed' })
      return
    }
    if (!checkLoopbackPost(req, res)) return
    const writeVisibility = deps.setShowDockOnOtherProviders
    const writeSegments = deps.setDockSegments
    if (writeVisibility === undefined && writeSegments === undefined) {
      json(res, 501, { error: 'settings-not-writable' })
      return
    }
    try {
      let body: unknown
      try {
        body = JSON.parse(await readBody(req))
      } catch {
        json(res, 400, { error: EXPECTED_DOCK_PREFERENCE })
        return
      }
      const record = body as { showDockOnOtherProviders?: unknown; dockSegments?: unknown } | null
      const visibility = record?.showDockOnOtherProviders
      const segments = record?.dockSegments
      // At least one field must be present and well-formed; each is validated
      // independently so a bad value never half-applies the other field.
      if (visibility === undefined && segments === undefined) {
        json(res, 400, { error: EXPECTED_DOCK_PREFERENCE })
        return
      }
      if (visibility !== undefined && typeof visibility !== 'boolean') {
        json(res, 400, { error: EXPECTED_DOCK_PREFERENCE })
        return
      }
      let ordered: DockSegment[] | undefined
      if (segments !== undefined) {
        if (!Array.isArray(segments) || segments.some(item => typeof item !== 'string')) {
          json(res, 400, { error: EXPECTED_DOCK_PREFERENCE })
          return
        }
        const known = segments.filter(
          (item): item is DockSegment =>
            (DOCK_SEGMENTS as readonly string[]).includes(item),
        )
        // An unknown name is a client/server drift, not an empty choice: reject
        // it so the write cannot silently drop a segment the card meant to keep.
        if (known.length !== segments.length) {
          json(res, 400, { error: EXPECTED_DOCK_PREFERENCE })
          return
        }
        // Normalize to render order here, not merely at write time: the answer
        // below is documented as "the persisted values", and echoing the order
        // the caller happened to tick would make that a lie while the stored
        // document said something else.
        ordered = DOCK_SEGMENTS.filter(segment => known.includes(segment))
      }
      const answer: { showDockOnOtherProviders?: boolean; dockSegments?: string[] } = {}
      if (visibility !== undefined) {
        if (writeVisibility === undefined || !await writeVisibility(visibility)) {
          json(res, 501, { error: 'settings-not-writable' })
          return
        }
        answer.showDockOnOtherProviders = visibility
      }
      if (ordered !== undefined) {
        if (writeSegments === undefined || !await writeSegments(ordered)) {
          json(res, 501, { error: 'settings-not-writable' })
          return
        }
        answer.dockSegments = ordered
      }
      // Answer with the persisted values so the card re-seeds from the Host
      // instead of trusting its own optimistic state.
      json(res, 200, answer)
    } catch (error: unknown) {
      json(res, 500, { error: safeMessage(error) })
    }
  }
}

/**
 * The daily check-in write handler.
 *
 * Same strict gate as the enabled-model write: POST only, loopback Host, a
 * loopback `Origin` when one is present, JSON content type. The upstream answer
 * is a plain outcome document, so the card never sees upstream error text
 * without a status classification. A missing executor answers 501 instead of
 * failing.
 */
export function codeBuddyCheckInHandler(
  deps: CodeBuddyStatusRouteOptions,
): (req: IncomingMessage, res: ServerResponse) => Promise<void> {
  return async (req, res) => {
    if (req.method !== 'POST') {
      json(res, 405, { error: 'method not allowed' })
      return
    }
    if (!hostIsLoopback(req.headers.host) || !originIsLoopback(req.headers.origin)) {
      json(res, 403, { error: 'request-not-trusted' })
      return
    }
    const type = req.headers['content-type']
    if (typeof type !== 'string' || !type.trim().toLowerCase().startsWith('application/json')) {
      json(res, 415, { error: 'content-type must be application/json' })
      return
    }
    try {
      // An optional `{id}` body targets a specific stored account; otherwise the
      // check-in rides the resolved (active) credential. A malformed body is a
      // client error, not a silent fallback to the active account.
      const parsed = await parseCheckInBody(req)
      if (parsed === undefined) {
        json(res, 400, { error: 'expected {"id"?: string}' })
        return
      }
      const targetId = typeof parsed.id === 'string' && parsed.id !== '' ? parsed.id : undefined
      if (deps.accountStore !== undefined && deps.trae !== undefined) {
        const document = await deps.accountStore.read()
        const id = targetId ?? document.activeId
        if (targetId !== undefined && document.accounts[targetId] === undefined) {
          json(res, 404, { error: 'account-not-found' })
          return
        }
        const target = id === undefined ? undefined : document.accounts[id]
        if (target?.provider === 'trae') {
          json(res, 200, await deps.trae.checkIn(target.id))
          return
        }
      }
      if (deps.checkIn === undefined) {
        json(res, 501, { error: 'check-in-unavailable' })
        return
      }
      let credential: import('./auth.ts').CodeBuddyCredential
      if (targetId !== undefined && deps.accountStore !== undefined) {
        const target = await deps.accountStore.credentialFor(targetId)
        if (target === undefined) {
          json(res, 404, { error: 'account-not-found' })
          return
        }
        // The active path (`resolve()`) refreshes on demand; a targeted account
        // does not, so refresh here when the stored token is about to expire.
        credential = await refreshIfNeeded(deps, target)
      } else {
        credential = await deps.store.resolve()
      }
      const outcome = await deps.checkIn(credential)
      // Record the result for the toast and the checked-in badge, for both the
      // targeted and the active path.
      const recordId = targetId ?? (await activeAccountId(deps))
      if (recordId !== undefined) {
        await deps.accountStore?.recordCheckIn(recordId, localDateKey(), outcome.status)
      }
      json(res, 200, outcome)
    } catch (error: unknown) {
      json(res, 500, { error: safeMessage(error) })
    }
  }
}

/** Minimal shape of the Peer a DSH 0.2.2+ WebServer admits a request through. */
interface RequestPeer {
  readonly principal?: { readonly kind?: string }
}

/**
 * Restrict a registered route to the Host owner.
 *
 * DSH 0.2.2 made authentication the default for WebServer routes and requires
 * administrative handlers to check the admitted Peer themselves: an
 * authenticated non-owner (for example a LiveShare `share-viewer`) must not
 * read credits or change accounts and settings. Older hosts pass no Peer at
 * all; there the per-handler loopback gate is the only guard, so an absent
 * Peer is allowed rather than turning every route into a 403 on 0.2.1.
 */
export function ownerOnly(
  handler: (req: IncomingMessage, res: ServerResponse) => void | Promise<void>,
): (req: IncomingMessage, res: ServerResponse, peer?: RequestPeer) => Promise<void> {
  return async (req, res, peer) => {
    if (peer !== undefined && peer.principal?.kind !== 'owner') {
      json(res, 403, { error: 'owner-required' })
      return
    }
    await handler(req, res)
  }
}

/** Mount the GET status route, the selection write route, the daily check-in route, and the account management routes. */
export function registerCodeBuddyStatusRoute(ctx: Context, deps: CodeBuddyStatusRouteOptions): void {
  ctx.effect(() => {
    // One memo per route: the card and the dock both poll this handler, and
    // the cache collapses their overlapping TTL windows into upstream calls.
    const creditsCache: { entry?: CreditsCacheEntry } = {}
    const dispose = ctx.webServer.register({
      kind: 'exact',
      auth: 'required',
      path: CODEBUDDY_STATUS_PATH,
      handler: ownerOnly(codeBuddyStatusHandler(deps, creditsCache)),
    })
    const disposeModels = ctx.webServer.register({
      kind: 'exact',
      auth: 'required',
      path: CODEBUDDY_MODELS_PATH,
      handler: ownerOnly(codeBuddyEnabledModelsHandler(deps)),
    })
    const disposeCatalogRefresh = ctx.webServer.register({
      kind: 'exact',
      auth: 'required',
      path: CODEBUDDY_CATALOG_REFRESH_PATH,
      handler: ownerOnly(codeBuddyCatalogRefreshHandler(deps)),
    })
    const disposeDockPreference = ctx.webServer.register({
      kind: 'exact',
      auth: 'required',
      path: CODEBUDDY_DOCK_PREFERENCE_PATH,
      handler: ownerOnly(codeBuddyDockPreferenceHandler(deps)),
    })
    const disposeEntrySwitches = ctx.webServer.register({
      kind: 'exact',
      auth: 'required',
      path: CODEBUDDY_ENTRY_SWITCHES_PATH,
      handler: ownerOnly(codeBuddyEntrySwitchesHandler(deps)),
    })
    const disposeCheckIn = ctx.webServer.register({
      kind: 'exact',
      auth: 'required',
      path: CODEBUDDY_CHECKIN_PATH,
      handler: ownerOnly(codeBuddyCheckInHandler(deps)),
    })
    const disposeAutoCheckIn = ctx.webServer.register({
      kind: 'exact',
      auth: 'required',
      path: CODEBUDDY_AUTO_CHECK_IN_PATH,
      handler: ownerOnly(codeBuddyAutoCheckInHandler(deps)),
    })
    const disposeLoginStart = ctx.webServer.register({
      kind: 'exact',
      auth: 'required',
      path: CODEBUDDY_LOGIN_START_PATH,
      handler: ownerOnly(codeBuddyLoginStartHandler(deps)),
    })
    const disposeLoginPoll = ctx.webServer.register({
      kind: 'exact',
      auth: 'required',
      path: CODEBUDDY_LOGIN_POLL_PATH,
      handler: ownerOnly(codeBuddyLoginPollHandler(deps)),
    })
    const disposeSwitch = ctx.webServer.register({
      kind: 'exact',
      auth: 'required',
      path: CODEBUDDY_SWITCH_ACCOUNT_PATH,
      handler: ownerOnly(codeBuddySwitchAccountHandler(deps)),
    })
    const disposeDelete = ctx.webServer.register({
      kind: 'exact',
      auth: 'required',
      path: CODEBUDDY_DELETE_ACCOUNT_PATH,
      handler: ownerOnly(codeBuddyDeleteAccountHandler(deps)),
    })
    const disposeImport = ctx.webServer.register({
      kind: 'exact',
      auth: 'required',
      path: CODEBUDDY_IMPORT_ACCOUNT_PATH,
      handler: ownerOnly(codeBuddyImportAccountHandler(deps)),
    })
    const disposeCreditStats = ctx.webServer.register({
      kind: 'exact',
      auth: 'required',
      path: CODEBUDDY_CREDIT_STATS_PATH,
      handler: ownerOnly(codeBuddyCreditStatsHandler(deps)),
    })
    return () => {
      dispose()
      disposeModels()
      disposeCatalogRefresh()
      disposeDockPreference()
      disposeEntrySwitches()
      disposeCheckIn()
      disposeAutoCheckIn()
      disposeLoginStart()
      disposeLoginPoll()
      disposeSwitch()
      disposeDelete()
      disposeImport()
      disposeCreditStats()
    }
  }, 'dsh-codebuddy-cli: Web status route')
}

/**
 * GET/POST the three built-in entry switches.
 *
 * The client half calls GET once at startup and registers only the surfaces it
 * is told to; POST comes from the panel's own switches tab. This lives on the
 * host rather than in localStorage because the client entry registers slots in
 * `apply()`, before any component renders — the decision has to be available
 * before registration, and a host-side setting also keeps the choice consistent
 * across browsers and DSH profiles.
 */
function codeBuddyEntrySwitchesHandler(
  deps: CodeBuddyStatusRouteOptions,
): (req: IncomingMessage, res: ServerResponse) => Promise<void> {
  return async (req, res) => {
    const read = deps.entrySwitches
    if (read === undefined) {
      json(res, 501, { error: 'settings-not-available' })
      return
    }
    if (req.method === 'GET') {
      json(res, 200, { ...DEFAULT_ENTRY_SWITCHES, ...read(), settingsWritable: deps.settingsWritable?.() === true })
      return
    }
    if (req.method !== 'POST') {
      json(res, 405, { error: 'method not allowed' })
      return
    }
    if (!checkLoopbackPost(req, res)) return
    const write = deps.setEntrySwitches
    if (write === undefined) {
      json(res, 501, { error: 'settings-not-writable' })
      return
    }
    let body: unknown
    try {
      body = JSON.parse(await readBody(req))
    } catch {
      json(res, 400, { error: 'expected {"settingsSection"?:boolean,"sidebarPanel"?:boolean,"pluginsConfig"?:boolean}' })
      return
    }
    if (typeof body !== 'object' || body === null) {
      json(res, 400, { error: 'expected an object' })
      return
    }
    const record = body as Record<string, unknown>
    // The settings row is the recovery path — it is what turns the others back
    // on — so the host refuses to switch it off rather than letting an operator
    // (or a stray script) lock every surface out of reach.
    if (record['settingsSection'] === false) {
      json(res, 400, {
        error: 'settingsSection cannot be turned off: it is the only entry that can re-enable the others',
      })
      return
    }
    const patch: Partial<CodeBuddyEntrySwitches> = {}
    let touched = 0
    for (const key of ['sidebarPanel', 'pluginsConfig'] as const) {
      const value = record[key]
      if (value === undefined) continue
      // Each field is validated on its own so one bad value never half-applies
      // the others.
      if (typeof value !== 'boolean') {
        json(res, 400, { error: key + ' must be a boolean' })
        return
      }
      patch[key] = value
      touched += 1
    }
    if (touched === 0) {
      json(res, 400, { error: 'no known switch in the body' })
      return
    }
    const ok = await write(patch)
    if (!ok) {
      json(res, 501, { error: 'settings-not-writable' })
      return
    }
    json(res, 200, { ...DEFAULT_ENTRY_SWITCHES, ...read(), settingsWritable: true })
  }
}

/**
 * Local `HH:mm` wall-clock time, 00:00 through 23:59. The scheduler compares
 * against the host's own clock, so no timezone is stored or accepted.
 */
const AUTO_CHECK_IN_TIME = /^([01]\d|2[0-3]):[0-5]\d$/

/** The 400 answer for a malformed auto-check-in body. */
const EXPECTED_AUTO_CHECK_IN =
  'expected {"enabled"?: boolean, "time"?: "HH:mm"}'

/**
 * The daily auto-check-in preference route.
 *
 * Reads and writes the preference the host scheduler uses; the card's settings
 * tab sends one optional field at a time so a time edit never toggles the
 * switch, and a toggle never resets the time. The stored value lives in the
 * plugin's settings section, so it survives a restart and stays editable
 * outside the card.
 */
function codeBuddyAutoCheckInHandler(
  deps: CodeBuddyStatusRouteOptions,
): (req: IncomingMessage, res: ServerResponse) => Promise<void> {
  return async (req, res) => {
    if (req.method !== 'POST') {
      json(res, 405, { error: 'method not allowed' })
      return
    }
    if (!checkLoopbackPost(req, res)) return
    const read = deps.autoCheckIn
    const write = deps.setAutoCheckIn
    if (read === undefined || write === undefined) {
      json(res, 501, { error: 'settings-not-writable' })
      return
    }
    let body: unknown
    try {
      body = JSON.parse(await readBody(req))
    } catch {
      json(res, 400, { error: EXPECTED_AUTO_CHECK_IN })
      return
    }
    if (typeof body !== 'object' || body === null || Array.isArray(body)) {
      json(res, 400, { error: EXPECTED_AUTO_CHECK_IN })
      return
    }
    const record = body as Record<string, unknown>
    const patch: CodeBuddyAutoCheckInPatch = {}
    let touched = 0
    if (record['enabled'] !== undefined) {
      if (typeof record['enabled'] !== 'boolean') {
        json(res, 400, { error: 'enabled must be a boolean' })
        return
      }
      patch.enabled = record['enabled']
      touched += 1
    }
    if (record['time'] !== undefined) {
      const time = record['time']
      if (typeof time !== 'string' || !AUTO_CHECK_IN_TIME.test(time)) {
        json(res, 400, { error: 'time must be "HH:mm" between 00:00 and 23:59' })
        return
      }
      patch.time = time
      touched += 1
    }
    if (touched === 0) {
      json(res, 400, { error: EXPECTED_AUTO_CHECK_IN })
      return
    }
    const ok = await write(patch)
    if (!ok) {
      json(res, 501, { error: 'settings-not-writable' })
      return
    }
    json(res, 200, { ...read(), settingsWritable: true })
  }
}

/**
 * Check loopback Host + Origin + JSON content type for a mutating POST.
 *
 * An *absent* Origin is allowed on purpose. `originIsLoopback` already rejects
 * every Origin that is present but not loopback, so a cross-site page cannot
 * reach these routes: its browser-sent Origin fails that check first. What an
 * absent Origin means is "not a cross-site browser request", and the DSH
 * Desktop app is exactly that case — it serves the UI from `dsh-app://app` and
 * proxies every non-static request through `forwardWebRequest`, which strips
 * `origin` (along with `host`, `cookie` and `sec-fetch-site`) before forwarding
 * to the Host. Demanding the header therefore broke every write route in the
 * desktop app while adding no protection a plain `curl` did not already have.
 */
function checkLoopbackPost(req: IncomingMessage, res: ServerResponse): boolean {
  if (!hostIsLoopback(req.headers.host) || !originIsLoopback(req.headers.origin)) {
    json(res, 403, { error: 'request-not-trusted' })
    return false
  }
  const type = req.headers['content-type']
  if (typeof type !== 'string' || !type.trim().toLowerCase().startsWith('application/json')) {
    json(res, 415, { error: 'content-type must be application/json' })
    return false
  }
  return true
}

/**
 * The login-start handler. POSTs to the upstream state endpoint and returns
 * the authUrl + state. The card opens the authUrl in a new tab and then polls
 * the poll endpoint.
 */
export function codeBuddyLoginStartHandler(
  deps: CodeBuddyStatusRouteOptions,
): (req: IncomingMessage, res: ServerResponse) => Promise<void> {
  return async (req, res) => {
    if (req.method !== 'POST') {
      json(res, 405, { error: 'method not allowed' })
      return
    }
    if (!checkLoopbackPost(req, res)) return
    let provider: unknown
    try {
      const raw = await readBody(req)
      if (raw.trim() !== '') {
        const parsed: unknown = JSON.parse(raw)
        if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) throw new Error('not an object')
        provider = (parsed as { provider?: unknown }).provider
      }
    } catch {
      json(res, 400, { error: 'expected {"provider"?: "codebuddy-cli"|"trae"}' })
      return
    }
    if (provider !== undefined && provider !== 'codebuddy-cli' && provider !== 'trae') {
      json(res, 400, { error: 'unknown provider' })
      return
    }
    if (provider === 'trae') {
      if (deps.trae === undefined) {
        json(res, 501, { error: 'login-unavailable' })
        return
      }
      try {
        const account = await deps.trae.login()
        json(res, 200, { ok: true, account } satisfies CodeBuddyLoginStartResult)
      } catch (error: unknown) {
        json(res, 200, { ok: false, error: safeMessage(error) } satisfies CodeBuddyLoginStartResult)
      }
      return
    }
    if (deps.loginStart === undefined || deps.resolveIdentity === undefined) {
      json(res, 501, { error: 'login-unavailable' })
      return
    }
    try {
      const identity = await deps.resolveIdentity()
      const { authUrl, state } = await deps.loginStart(identity)
      json(res, 200, { ok: true, authUrl, state } satisfies CodeBuddyLoginStartResult)
    } catch (error: unknown) {
      json(res, 200, { ok: false, error: safeMessage(error) } satisfies CodeBuddyLoginStartResult)
    }
  }
}

/**
 * The login-poll handler. Polls the upstream token endpoint once; on success
 * stores the account and returns it. The card polls this every few seconds.
 */
export function codeBuddyLoginPollHandler(
  deps: CodeBuddyStatusRouteOptions,
): (req: IncomingMessage, res: ServerResponse) => Promise<void> {
  return async (req, res) => {
    if (req.method !== 'POST') {
      json(res, 405, { error: 'method not allowed' })
      return
    }
    if (!checkLoopbackPost(req, res)) return
    if (deps.loginPoll === undefined || deps.resolveIdentity === undefined || deps.accountStore === undefined) {
      json(res, 501, { error: 'login-unavailable' })
      return
    }
    try {
      const body = await readBody(req)
      let parsed: { state?: unknown }
      try {
        parsed = JSON.parse(body)
      } catch {
        json(res, 400, { error: 'expected {"state": string}' })
        return
      }
      const state = typeof parsed.state === 'string' ? parsed.state : ''
      if (state === '') {
        json(res, 400, { error: 'expected {"state": string}' })
        return
      }
      const identity = await deps.resolveIdentity()
      const result = await deps.loginPoll(state, identity)
      if (result === undefined) {
        json(res, 200, { done: false } satisfies CodeBuddyLoginPollResult)
        return
      }
      // Store the new account and set it active.
      const id = generateAccountId()
      const stored = await deps.accountStore.add({
        id,
        uid: result.uid,
        ...result.nickname !== undefined ? { nickname: result.nickname } : {},
        domain: result.domain,
        ...result.enterpriseId !== undefined ? { enterpriseId: result.enterpriseId } : {},
        accessToken: result.accessToken,
        refreshToken: result.refreshToken,
        expiresAtMs: result.expiresAtMs,
        ...result.refreshExpiresAtMs !== undefined ? { refreshExpiresAtMs: result.refreshExpiresAtMs } : {},
      })
      await deps.accountStore.setActive(id)
      // A fresh credential can change which models the upstream serves (or
      // simply make the catalog reachable again after a signed-out boot).
      await refreshModelsAfterAccountChange(deps)
      json(res, 200, {
        done: true,
        account: toWebAccount({ ...stored, active: true }),
      } satisfies CodeBuddyLoginPollResult)
    } catch (error: unknown) {
      json(res, 200, { done: true, error: safeMessage(error) } satisfies CodeBuddyLoginPollResult)
    }
  }
}

/**
 * Decode identity claims from a pasted access token JWT.
 *
 * Display-only metadata: the signature is not verified, because these values
 * never authorize anything (the refresh answer and the token itself do). Any
 * malformed token yields undefined rather than throwing, so a paste that is
 * not a JWT at all still imports.
 */
function claimsFromToken(accessToken: string): Record<string, unknown> | undefined {
  const parts = accessToken.split('.')
  if (parts.length < 2) return undefined
  const payload = parts[1]
  if (payload === undefined || payload === '') return undefined
  try {
    const padded = payload.replace(/-/gu, '+').replace(/_/gu, '/')
    const parsed: unknown = JSON.parse(Buffer.from(padded, 'base64').toString('utf8'))
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return undefined
    return parsed as Record<string, unknown>
  } catch {
    return undefined
  }
}

/** Read a non-empty string claim. */
function claimString(claims: Record<string, unknown> | undefined, key: string): string | undefined {
  if (claims === undefined) return undefined
  const value = claims[key]
  return typeof value === 'string' && value !== '' ? value : undefined
}

/**
 * The import-account handler: add an identity from a pasted token pair.
 *
 * Order matters and is the point of this route. Identity is derived locally,
 * then the refresh token is exchanged upstream, and only a successful exchange
 * writes to the account store — an unverified pair must never appear in the
 * account list. The exchange also *replaces* both tokens with the answer:
 * upstream rotates the refresh token on every call and does not invalidate the
 * previous one, so storing the pasted pair verbatim would leave a second,
 * permanently valid credential alive on the server that nothing here tracks.
 *
 * @param deps - route dependencies; the import needs the account store plus
 * both upstream calls.
 * @returns the route handler.
 */
export function codeBuddyImportAccountHandler(
  deps: CodeBuddyStatusRouteOptions,
): (req: IncomingMessage, res: ServerResponse) => Promise<void> {
  return async (req, res) => {
    if (req.method !== 'POST') {
      json(res, 405, { error: 'method not allowed' })
      return
    }
    if (!checkLoopbackPost(req, res)) return
    if (deps.accountStore === undefined || deps.refreshToken === undefined) {
      json(res, 501, { error: 'accounts-unavailable' })
      return
    }
    // Without the catalog probe the route cannot prove the credential serves
    // chat, so it refuses instead of storing a token it never exercised.
    const fetchModels = deps.client.fetchModels
    if (fetchModels === undefined) {
      json(res, 501, { error: 'import-unavailable' })
      return
    }
    try {
      const raw = await readBody(req)
      let parsed: { refreshToken?: unknown, accessToken?: unknown, domain?: unknown, nickname?: unknown, enterpriseId?: unknown }
      try {
        parsed = JSON.parse(raw)
      } catch {
        json(res, 400, { error: 'expected {"refreshToken": string}' })
        return
      }
      const refreshToken = typeof parsed.refreshToken === 'string' ? parsed.refreshToken.trim() : ''
      if (refreshToken === '') {
        json(res, 400, { error: 'expected {"refreshToken": string}' })
        return
      }
      const pastedAccess = typeof parsed.accessToken === 'string' ? parsed.accessToken.trim() : ''
      const pastedDomain = typeof parsed.domain === 'string' ? parsed.domain.trim() : ''
      const nicknameHint = typeof parsed.nickname === 'string' && parsed.nickname !== '' ? parsed.nickname : undefined
      const enterpriseHint = typeof parsed.enterpriseId === 'string' && parsed.enterpriseId !== ''
        ? parsed.enterpriseId
        : undefined

      // Identity hints come from the pasted access token when there is one.
      const claims = pastedAccess === '' ? undefined : claimsFromToken(pastedAccess)
      const uidFromToken = claimString(claims, 'sub')
      const nicknameFromToken = claimString(claims, 'nickname') ?? claimString(claims, 'preferred_username')
      const enterpriseFromToken = claimString(claims, 'enterprise_id')

      // Probe with the refresh token: it is the credential that both proves the
      // account is live and yields the tokens we store. The domain decides
      // which regional upstream is called, so an explicit choice wins, then the
      // pasted token's region, then the CN default.
      const probeDomain = pastedDomain !== ''
        ? pastedDomain
        : (regionOf(domainFromClaims(claims) ?? '') === 'global' ? (domainFromClaims(claims) ?? '') : '')
      const probe = {
        accessToken: pastedAccess,
        refreshToken,
        expiresAtMs: 0,
        domain: probeDomain,
        uid: uidFromToken ?? '',
        source: 'dsh' as const,
        ...enterpriseFromToken !== undefined ? { enterpriseId: enterpriseFromToken } : {},
      }
      const outcome = await deps.refreshToken(probe)

      // With an access token in hand, confirm the account can actually be
      // served: a refresh can succeed for a session the chat endpoint rejects.
      const accessToken = outcome.accessToken
      const resolvedDomain = outcome.domain ?? probeDomain
      const now = Date.now()
      const credential = {
        accessToken,
        refreshToken: outcome.refreshToken ?? refreshToken,
        expiresAtMs: outcome.expiresInSec !== undefined ? now + outcome.expiresInSec * 1000 : now + 3600_000,
        domain: resolvedDomain,
        uid: uidFromToken ?? '',
        source: 'dsh' as const,
        ...outcome.refreshExpiresInSec !== undefined
          ? { refreshExpiresAtMs: now + outcome.refreshExpiresInSec * 1000 }
          : {},
        ...enterpriseFromToken !== undefined ? { enterpriseId: enterpriseFromToken } : {},
      }
      await fetchModels(credential)

      // Pull the credit ledger while we already hold a fresh credential: the
      // account card is useless without it, and waiting for the host's next
      // poll leaves a visible empty window right after a successful import.
      // A credits failure must not fail the import — the account is already
      // proven live, and the panel fills on the next status refresh.
      let credits: CodeBuddyWebCredits | undefined
      try {
        credits = await deps.client.fetchCredits(credential)
      } catch {
        credits = undefined
      }

      // Identity the refresh answer cannot supply is read from the freshly
      // minted access token, which is the authoritative source.
      const freshClaims = claimsFromToken(accessToken)
      const uid = uidFromToken ?? claimString(freshClaims, 'sub') ?? ''
      const enterpriseId = enterpriseHint ?? enterpriseFromToken ?? claimString(freshClaims, 'enterprise_id')
      const nickname = nicknameHint ?? nicknameFromToken
        ?? claimString(freshClaims, 'nickname')
        ?? claimString(freshClaims, 'preferred_username')

      const id = generateAccountId()
      const stored = await deps.accountStore.add({
        id,
        uid,
        ...nickname !== undefined ? { nickname } : {},
        domain: resolvedDomain,
        ...enterpriseId !== undefined ? { enterpriseId } : {},
        accessToken,
        refreshToken: credential.refreshToken,
        expiresAtMs: credential.expiresAtMs,
        ...credential.refreshExpiresAtMs !== undefined
          ? { refreshExpiresAtMs: credential.refreshExpiresAtMs }
          : {},
      })
      await deps.accountStore.setActive(id)
      // The new credential can unblock the catalog immediately; the periodic
      // retry would otherwise take up to its backoff interval to notice.
      await refreshModelsAfterAccountChange(deps)
      // Seed the per-account credit cache with what the probe just read, so the
      // status refresh the client fires immediately afterwards reuses this
      // answer instead of racing a second upstream call (and instead of
      // rendering an empty panel if that second call happens to fail).
      if (credits !== undefined) {
        const at = Date.now()
        accountCreditsCache.set(id, { at, payload: { credits, creditUpdatedAtMs: at } })
      }
      json(res, 200, {
        ok: true,
        account: toWebAccount({ ...stored, active: true }),
        ...credits !== undefined ? { credits } : {},
      } satisfies CodeBuddyImportAccountResult)
    } catch (error: unknown) {
      // Nothing was written: the store is only mutated after the probes pass.
      json(res, 200, { ok: false, error: safeMessage(error) } satisfies CodeBuddyImportAccountResult)
    }
  }
}

/**
 * Read the login domain embedded in token claims.
 *
 * Some tokens carry the issuing host directly (`domain`, `iss`); the mapping is
 * only used to pick a region, so a best-effort read is enough and an absent
 * value simply falls through to the caller's default.
 */
function domainFromClaims(claims: Record<string, unknown> | undefined): string | undefined {
  const direct = claimString(claims, 'domain')
  if (direct !== undefined) return direct
  const issuer = claimString(claims, 'iss')
  if (issuer === undefined) return undefined
  if (issuer.includes('workbuddy.ai')) return 'workbuddy.ai'
  if (issuer.includes('codebuddy.cn')) return 'www.codebuddy.cn'
  return undefined
}

/**
 * The switch-account handler. Sets the active account by id.
 */
export function codeBuddySwitchAccountHandler(
  deps: CodeBuddyStatusRouteOptions,
): (req: IncomingMessage, res: ServerResponse) => Promise<void> {
  return async (req, res) => {
    if (req.method !== 'POST') {
      json(res, 405, { error: 'method not allowed' })
      return
    }
    if (!checkLoopbackPost(req, res)) return
    if (deps.accountStore === undefined) {
      json(res, 501, { error: 'accounts-unavailable' })
      return
    }
    try {
      const body = await readBody(req)
      let parsed: { id?: unknown }
      try {
        parsed = JSON.parse(body)
      } catch {
        json(res, 400, { error: 'expected {"id": string}' })
        return
      }
      const id = typeof parsed.id === 'string' ? parsed.id : ''
      if (id === '') {
        json(res, 400, { error: 'expected {"id": string}' })
        return
      }
      const ok = await deps.accountStore.setActive(id)
      if (!ok) {
        json(res, 404, { error: 'account not found' })
        return
      }
      // Another account may see a different server-side model roster.
      await refreshModelsAfterAccountChange(deps)
      json(res, 200, { ok: true })
    } catch (error: unknown) {
      json(res, 500, { error: safeMessage(error) })
    }
  }
}

/**
 * The delete-account handler. Removes an account by id.
 */
export function codeBuddyDeleteAccountHandler(
  deps: CodeBuddyStatusRouteOptions,
): (req: IncomingMessage, res: ServerResponse) => Promise<void> {
  return async (req, res) => {
    if (req.method !== 'POST') {
      json(res, 405, { error: 'method not allowed' })
      return
    }
    if (!checkLoopbackPost(req, res)) return
    if (deps.accountStore === undefined) {
      json(res, 501, { error: 'accounts-unavailable' })
      return
    }
    try {
      const body = await readBody(req)
      let parsed: { id?: unknown }
      try {
        parsed = JSON.parse(body)
      } catch {
        json(res, 400, { error: 'expected {"id": string}' })
        return
      }
      const id = typeof parsed.id === 'string' ? parsed.id : ''
      if (id === '') {
        json(res, 400, { error: 'expected {"id": string}' })
        return
      }
      const ok = await deps.accountStore.remove(id)
      if (!ok) {
        json(res, 404, { error: 'account not found' })
        return
      }
      accountCreditsCache.delete(id)
      usageCache.delete(id)
      await refreshModelsAfterAccountChange(deps)
      json(res, 200, { ok: true })
    } catch (error: unknown) {
      json(res, 500, { error: safeMessage(error) })
    }
  }
}

/** Per-account usage answers, so repeated panel visits share one fetch. */
const usageCache = new Map<string, { at: number; stats: import('./upstream.ts').CodeBuddyUsageStats }>()
/** TTL for per-account usage answers within one process. */
const USAGE_CACHE_TTL_MS = 5 * 60 * 1000

/**
 * Build the aggregated credit-statistics document by fetching each stored
 * account's official usage (cached per account) and merging the results.
 */
async function buildCreditStats(deps: CodeBuddyStatusRouteOptions): Promise<CodeBuddyCreditStats> {
  if (deps.accountStore === undefined) {
    throw new Error('account store unavailable')
  }
  if (deps.fetchUsage === undefined) {
    throw new Error('official-usage fetch unavailable')
  }
  const fetchUsage = deps.fetchUsage
  // TRAE accounts have their own statistics source and are excluded from the
  // CodeBuddy aggregation; CodeBuddy accounts aggregate as before.
  const accountList = (await deps.accountStore.summaries())
    .filter(account => account.provider !== 'trae')
  const collectedAt = Date.now()
  const accountStats: CodeBuddyWebUsageAccount[] = []
  const dailyMap = new Map<string, CodeBuddyWebUsageDaily>()
  const modelMap = new Map<string, { requestCount: number; credit: number }>()
  let allRequests: { ts: number; row: CodeBuddyWebUsageRow }[] = []
  let successCount = 0
  let today = 0
  let week = 0
  let month = 0
  const monthPrefix = new Date().getFullYear().toString() + '-' + (new Date().getMonth() + 1).toString().padStart(2, '0')

  await Promise.all(accountList.map(async (account) => {
    const credential = await deps.accountStore!.credentialFor(account.id)
    if (credential === undefined) return
    const cacheHit = usageCache.get(account.id)
    let stats: import('./upstream.ts').CodeBuddyUsageStats
    if (cacheHit !== undefined && Date.now() - cacheHit.at < USAGE_CACHE_TTL_MS) {
      stats = cacheHit.stats
    } else {
      try {
        stats = await fetchUsage(credential)
        usageCache.set(account.id, { at: Date.now(), stats })
      } catch (error: unknown) {
        accountStats.push({
          accountId: account.id,
          accountName: account.nickname ?? account.uid ?? account.id,
          ok: false,
          usageToday: null,
          usage7Days: null,
          usageThisMonth: null,
          error: safeMessage(error),
        })
        return
      }
    }
    if (stats.status === 'unavailable') {
      accountStats.push({
        accountId: account.id,
        accountName: account.nickname ?? account.uid ?? account.id,
        ok: false,
        usageToday: null,
        usage7Days: null,
        usageThisMonth: null,
      })
      return
    }
    successCount += 1
    accountStats.push({
      accountId: account.id,
      accountName: account.nickname ?? account.uid ?? account.id,
      ok: true,
      usageToday: stats.summary.usageToday,
      usage7Days: stats.summary.usage7Days,
      usageThisMonth: stats.summary.usageThisMonth,
      daily: stats.daily,
      models: stats.models,
    })
    today += stats.summary.usageToday
    week += stats.summary.usage7Days
    month += stats.summary.usageThisMonth
    for (const daily of stats.daily) {
      const existing = dailyMap.get(daily.date) ?? { date: daily.date, usage: 0 }
      existing.usage += daily.usage
      if (daily.models !== undefined) {
        const models = existing.models === undefined ? [] : [...existing.models]
        for (const model of daily.models) {
          const idx = models.findIndex(m => m.model === model.model)
          const current = idx !== -1 ? models[idx] : undefined
          if (current !== undefined) {
            models[idx] = {
              ...current,
              requestCount: current.requestCount + model.requestCount,
              credit: current.credit + model.credit,
            }
          } else {
            models.push({ ...model })
          }
        }
        existing.models = models
      }
      dailyMap.set(daily.date, existing)
    }
    for (const model of stats.models) {
      const existing = modelMap.get(model.model) ?? { requestCount: 0, credit: 0 }
      existing.requestCount += model.requestCount
      existing.credit += model.credit
      modelMap.set(model.model, existing)
    }
    allRequests.push(...stats.requests.map((row, index) => ({
      ts: row.ts - index / 1e6,
      row: {
        requestId: row.requestId,
        model: row.model,
        client: row.client,
        credit: row.credit,
        requestTime: row.requestTime,
        date: row.date,
        accountId: account.id,
        accountName: account.nickname ?? account.uid ?? account.id,
      },
    })))
  }))

  const status: CodeBuddyCreditStats['status'] = accountList.length === 0
    ? 'unavailable'
    : successCount === accountList.length
      ? 'complete'
      : successCount > 0
        ? 'partial'
        : 'unavailable'
  const daily = [...dailyMap.values()]
    .sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : 0)
  const sortedRequests = allRequests.sort((a, b) => b.ts - a.ts).map(entry => entry.row)
  const detailLimit = 100
  return {
    status,
    rangeStart: daily.length > 0 ? daily[0]!.date : '',
    rangeEnd: daily.length > 0 ? daily[daily.length - 1]!.date : '',
    collectedAt,
    summary: { usageToday: today, usage7Days: week, usageThisMonth: month },
    daily,
    models: [...modelMap.entries()]
      .map(([model, { requestCount, credit }]) => ({ model, requestCount, credit }))
      .sort((a, b) => b.credit - a.credit || b.requestCount - a.requestCount || a.model.localeCompare(b.model)),
    requests: sortedRequests.slice(0, detailLimit),
    accounts: accountStats,
    detailLimit,
  }
}

/**
 * The credit-statistics handler. GET returns the cached-or-fresh aggregated
 * statistics; POST with `{refresh: true}` forces a re-fetch of every account's
 * official usage. The panel uses this to show today / 7-day / month totals,
 * a daily trend chart, per-model breakdown and the recent request list.
 */
export function codeBuddyCreditStatsHandler(
  deps: CodeBuddyStatusRouteOptions,
): (req: IncomingMessage, res: ServerResponse) => Promise<void> {
  return async (req, res) => {
    if (!loopbackRequest(req)) {
      json(res, 403, { error: 'request-not-trusted' })
      return
    }
    let refresh = false
    if (req.method === 'POST') {
      if (!checkLoopbackPost(req, res)) return
      try {
        const body = await readBody(req)
        const parsed: unknown = JSON.parse(body)
        refresh = (parsed as { refresh?: unknown } | null | undefined)?.refresh === true
      } catch {
        json(res, 400, { error: 'expected {"refresh": boolean}' })
        return
      }
    } else if (req.method !== 'GET') {
      json(res, 405, { error: 'method not allowed' })
      return
    }
    try {
      if (refresh) usageCache.clear()
      if (deps.trae !== undefined && deps.accountStore !== undefined) {
        const document = await deps.accountStore.read()
        const active = document.activeId === undefined ? undefined : document.accounts[document.activeId]
        if (active?.provider === 'trae') {
          json(res, 200, await deps.trae.stats() satisfies CodeBuddyCreditStats)
          return
        }
      }
      const stats = await buildCreditStats(deps)
      json(res, 200, stats satisfies CodeBuddyCreditStats)
    } catch (error: unknown) {
      json(res, 500, { error: safeMessage(error) })
    }
  }
}
