/**
 * The `codebuddy` pi-ai provider: one loopback-backed adapter registered
 * into the Harness LLM seam, assembled from public `dsh-llm-pi-ai`
 * extension points the way `dsh-codex-connect` assembles its Codex route.
 *
 * @module dsh-codebuddy-cli/adapter
 */

import { createProvider } from '@earendil-works/pi-ai'
import type { Api, AuthContext, CredentialStore, Model, ModelThinkingLevel, Provider, ThinkingLevelMap } from '@earendil-works/pi-ai'
import { openAICompletionsApi } from '@earendil-works/pi-ai/api/openai-completions.lazy'
import { resolveRetryPolicy } from '@deepseek-ai/dsh-llm'
import type { LlmModelInfo, LlmResolvedModelInfo } from '@deepseek-ai/dsh-llm'
import { PiAiAdapter } from '@deepseek-ai/dsh-llm-pi-ai'
import type { ResolvedPiAiProviderProfile } from '@deepseek-ai/dsh-llm-pi-ai'
import type { AttachmentStore } from '@deepseek-ai/dsh-attachment'
import type { CodeBuddyCredentialStore } from './auth.ts'
import { filterEnabledModels } from './catalog.ts'
import type { CodeBuddyCatalog, CodeBuddyModelInfo } from './catalog.ts'
import type { CodeBuddyShim } from './shim.ts'
import { normalizeCredits } from './upstream.ts'
import type { CodeBuddyEffort } from './upstream.ts'

/** Provider route this bundle owns. */
export const CODEBUDDY_PROVIDER = 'codebuddy-cli'

/** Provider idle ceiling while one stream read is outstanding. */
export const CODEBUDDY_STREAM_IDLE_TIMEOUT_MS = 300_000

/**
 * Image-request budgets at the dsh-llm-pi-ai defaults. Since DSH 0.3 these
 * resolved-profile fields are read directly by `PiAiAdapter`:
 *
 * - `maxRequestImageBytes`: aggregate base64 payload bound for one request.
 * - `maxRequestImages`: retained-image count bound for one request.
 * - `imageOffloadCountQuantum`: how many images one overflow offload removes.
 * - `requestImageBudgetCount`: divisors sharing the aggregate byte budget.
 * - `requestImagePixelBudget`: aggregate total-pixel bound.
 * - `maxImageBytes`: per-image cap in raw encoded bytes. The public config
 *   spelling `requestImageMaxBytes` is not read from a resolved profile.
 *
 * They bound requests to models whose catalog entry declares `supportsImages`;
 * text-only models never receive images. The profile is constructed literally,
 * not parsed through the host's zod schema, so schema defaults never apply:
 * every field the host reads must be present here (#22 — a missing
 * `requestImageBudgetCount` made `maxImageBytes` NaN, and every image-bearing
 * request failed `INVALID_ATTACHMENT_REF`).
 */
export const REQUEST_IMAGE_BUDGETS = {
  maxRequestImageBytes: 20_971_520,
  maxRequestImages: 50,
  imageOffloadCountQuantum: 10,
  requestImageBudgetCount: 20,
  requestImagePixelBudget: 4_194_304,
  maxImageBytes: 1_048_576,
} as const

/** Fields every supported host reads from the hand-built image budget profile. */
const REQUIRED_IMAGE_BUDGET_FIELDS = [
  'maxRequestImageBytes',
  'maxRequestImages',
  'imageOffloadCountQuantum',
  'requestImageBudgetCount',
  'requestImagePixelBudget',
  'maxImageBytes',
] as const

/**
 * Reject a budget object the host would turn into `NaN` or a non-positive cap.
 *
 * The host's `resolveImageRequestBudget()` divides `maxRequestImageBytes` by
 * `requestImageBudgetCount`; an absent divisor silently becomes `NaN`, and the
 * error it eventually reports names `maxImageBytes` instead of the missing
 * field. This guard keeps the failure at the plugin boundary and names the
 * field that is actually wrong.
 *
 * @param budgets - values about to be merged into the resolved profile.
 * @throws when a required field is missing or not a positive safe integer.
 */
export function assertImageBudgets(
  budgets: Readonly<Record<string, number | undefined>> = REQUEST_IMAGE_BUDGETS,
): void {
  for (const field of REQUIRED_IMAGE_BUDGET_FIELDS) {
    const value = budgets[field]
    if (value === undefined) {
      throw new Error(`dsh-codebuddy-cli: image budget ${field} is missing`)
    }
    if (!Number.isSafeInteger(value) || value <= 0) {
      throw new Error(
        `dsh-codebuddy-cli: image budget ${field} must be a positive safe integer (received ${String(value)})`,
      )
    }
  }
  const count = budgets['requestImageBudgetCount']
  const total = budgets['maxRequestImageBytes']
  if (count !== undefined && total !== undefined && count > Math.floor(total / 4)) {
    throw new Error(
      'dsh-codebuddy-cli: maxRequestImageBytes must allow four base64 bytes per requestImageBudgetCount',
    )
  }
}

/**
 * Inert pi-ai auth plane. The codebuddy route authenticates only through the
 * shim shared secret resolved per request by `resolveApiKey`, so pi-ai's own
 * credential lifecycle and ambient discovery must never manufacture a
 * credential for it. `PiAiAdapterOptions.auth` is required since 0.1.1-rc.2;
 * every ambient question here answers "nothing stored, nothing set".
 */
const INERT_AUTH: { credentials: CredentialStore; authContext: AuthContext } = {
  credentials: {
    async read() { return undefined },
    async list() { return [] },
    async modify() {
      throw new Error('dsh-codebuddy-cli: the codebuddy route has no pi-ai credential lifecycle')
    },
    async delete() {},
  },
  authContext: {
    async env() { return undefined },
    async fileExists() { return false },
  },
}

/** No per-token pricing is knowable for a subscription quota; report zero. */
const NO_COST = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 } as const

/**
 * The suffix appended to a model's display name so its billing rate is visible
 * wherever the name is shown.
 *
 * The separator is a middle dot rather than a hyphen or colon: model names
 * already contain hyphens (`GLM-5.3-Flash`, `Deepseek-V4-Flash`), so a hyphen
 * separator would be ambiguous about where the name ends and the rate begins.
 */
const RATE_SEPARATOR = ' · '

/**
 * Append the billing rate to one model's display name.
 *
 * The rate AND the declared promo badges ride the *name* alone: since DSH
 * 0.1.2 the composer's model seat (`ModelSelect`) renders `model.name` only —
 * `description` is no longer read there at all (the 0.1.1-era client rendered
 * it, which is why the badges used to be visible in the seat). The `/model`
 * popup renders the name too, so a separate `description` copy would either
 * duplicate (rate) or vanish (badges) depending on client generation.
 *
 * This is display-only and cannot affect routing: the wire request is built
 * from `model.id` (pi-ai's completions API sets `model: model.id`), the
 * selection a picker submits is `{provider, model: id, reasoningEffort}`, and
 * `dsh-llm` validates `name` as a non-empty string without comparing its
 * contents. Nothing in the host resolves a model *by* name.
 */

/**
 * The catalog display suffix: the billing rate followed by the declared promo
 * badges (`限时免费`, `夜间折扣`), or undefined when the row carries neither.
 * The badge labels are the upstream's own spellings and the host seam has no
 * locale service, so non-Chinese UIs see them verbatim — accepted until the
 * picker grows a localized badge slot.
 */
function displaySuffix(info: CodeBuddyModelInfo): string | undefined {
  const parts = [
    normalizeCredits(info.billing?.credits),
    ...(info.billing?.badges ?? []),
  ].filter((part): part is string => part !== undefined && part !== '')
  return parts.length === 0 ? undefined : parts.join(' · ')
}

/** Append the catalog display suffix to one model's display name. */
function withCatalogDisplay(name: string, info: CodeBuddyModelInfo): string {
  const suffix = displaySuffix(info)
  return suffix === undefined ? name : `${name}${RATE_SEPARATOR}${suffix}`
}
function withRate(name: string, info: CodeBuddyModelInfo): string {
  const rate = normalizeCredits(info.billing?.credits)
  return rate === undefined ? name : `${name}${RATE_SEPARATOR}${rate}`
}

/** Constructor dependencies. */
export interface CodeBuddyAdapterOptions {
  shim: CodeBuddyShim
  store: CodeBuddyCredentialStore
  catalog: CodeBuddyCatalog
  /**
   * Read the user's enabled-model allowlist at call time. Undefined (or an
   * empty answer) offers the whole catalog; see {@link filterEnabledModels}.
   * Read live rather than captured so a settings edit applies to the next
   * picker read without re-registering the provider.
  */
  enabledModels?: () => readonly string[] | undefined
  /**
   * Read per-model local limit overrides at call time, keyed by model id.
   * Values only ever narrow the catalog; see {@link narrowedModelLimit}.
   */
  modelOverrides?: () => CodeBuddyModelOverrides | undefined
  /** Resolve the durable attachment service at request time, when present. */
  resolveAttachments?: () => AttachmentStore | undefined
}

/** Per-model local overrides of the catalog-advertised limits. */
export interface CodeBuddyModelOverride {
  /** A lower context window, in tokens; values at or above the catalog value are ignored. */
  contextWindow?: number
  /** A lower per-request output cap; values at or above the catalog value are ignored. */
  maxTokens?: number
}

/** Per-model overrides keyed by model id. */
export type CodeBuddyModelOverrides = Readonly<Record<string, CodeBuddyModelOverride>>

/** What {@link createCodeBuddyAdapter} hands back. */
export interface CodeBuddyAdapter {
  adapter: PiAiAdapter
  /** Rebuild the adapter's provider snapshot; call after a catalog update. */
  invalidate: () => void
}

/**
 * The effort ladder the upstream accepts, in pi-ai's level spelling. Verified
 * against the live endpoint: every one of these is accepted for both
 * declared-set rows and old-form rows, while an unrecognized value is rejected
 * with `code 11150 the reasoning effort value is not supported by the current
 * model`. This is the same fixed ladder the official CLI carries
 * (`normalizeReasoningEffort` allows `minimal low medium high xhigh max`), and
 * the CLI applies it to any reasoning-capable model without consulting a
 * per-model set.
 */
const STANDARD_EFFORTS: readonly CodeBuddyEffort[] = ['low', 'medium', 'high', 'xhigh', 'max']

/**
 * Resolve a CodeBuddy model's reasoning capability into pi-ai's
 * `thinkingLevelMap` (every level pinned to its wire spelling or `null` for
 * unsupported), mirroring `dsh-llm-pi-ai`'s own `resolveModelReasoning`.
 *
 * Two upstream row shapes exist and they are handled differently:
 *
 * - **Declared set** (`reasoning.supportedEfforts`): the model advertises the
 *   exact ladder it accepts, so the control offers exactly those values.
 * - **Old form** (`reasoning.effort` + `summary`, no `supportedEfforts`): the
 *   row carries no ladder, but that is *not* a statement that no effort can be
 *   chosen. The official CLI treats exactly these rows as fully adjustable —
 *   it gates only on `supportsReasoning` and then applies its global
 *   `reasoningEffort` setting — and the live endpoint accepts the whole
 *   standard ladder for them. Surfacing no control here is what made
 *   DeepSeek-V4.1-Flash appear to have no effort selector while GLM-5.3-Flash
 *   did.
 *
 * `off` never carries a wire spelling. pi-ai treats `off` as "send no
 * `reasoning_effort` at all", and it resolves that by reading this map: with a
 * `null` entry it omits the field, while a *string* entry is transmitted
 * verbatim. Since CodeBuddy's ladder is exactly `low…max` and it rejects any
 * other spelling (`code 11150`), mapping `off` to the string `'off'` made every
 * Default selection send `reasoning_effort: "off"` — an upstream error, not a
 * "thinking disabled" instruction. Leaving `off` as `null` is what makes Default
 * work: no effort is sent and the model applies its own default.
 *
 * A model whose declared set never includes a level maps it to `null`, so the
 * control hides it. `minimal` is not in the upstream vocabulary at all.
 */
export function reasoningFields(info: CodeBuddyModelInfo): { reasoning: boolean; thinkingLevelMap?: ThinkingLevelMap } {
  const reasoning = info.reasoning
  if (reasoning === undefined || reasoning.supports !== true) {
    // Not a reasoning model: pi-ai reads a falsy `reasoning` as "off only".
    return { reasoning: false }
  }
  // A declared set wins when present; otherwise the model still accepts the
  // standard ladder, which is what the official CLI sends for this row shape.
  const declared = reasoning.supportedEfforts
  const efforts: readonly CodeBuddyEffort[] = declared === undefined || declared.length === 0
    ? STANDARD_EFFORTS
    : declared
  const map: Record<ModelThinkingLevel, string | null> = {
    // Always null: "off" is expressed by omitting the field, never by a value.
    // `canDisableThinking` describes what the model can do, not a wire token,
    // and the upstream has no `off` spelling to send.
    off: null,
    // `minimal` is not in the upstream effort vocabulary (EFFORT_VALUES), so
    // no declared set can ever contain it.
    minimal: null,
    low: efforts.includes('low') ? 'low' : null,
    medium: efforts.includes('medium') ? 'medium' : null,
    high: efforts.includes('high') ? 'high' : null,
    xhigh: efforts.includes('xhigh') ? 'xhigh' : null,
    max: efforts.includes('max') ? 'max' : null,
  }
  return { reasoning: true, thinkingLevelMap: map as ThinkingLevelMap }
}

/**
 * Narrow one catalog limit with a user override.
 *
 * The catalog value is what the CodeBuddy endpoint actually accepts, so an
 * override may only LOWER it. A missing, malformed (zero/negative/fractional)
 * or non-narrowing value is ignored: advertising a larger window would only
 * make DSH size its compaction threshold for a context the route rejects.
 *
 * @param catalogValue - the value the catalog declares.
 * @param override - the user's requested value, if any.
 * @returns the effective value.
 */
export function narrowedModelLimit(catalogValue: number, override: number | undefined): number {
  if (override === undefined) return catalogValue
  if (!Number.isSafeInteger(override) || override <= 0) return catalogValue
  return override < catalogValue ? override : catalogValue
}

/** Build one pi-ai model descriptor pointing at the loopback shim. */
function toPiModel(info: CodeBuddyModelInfo, baseUrl: string, override?: CodeBuddyModelOverride): Model<Api> {
  return {
    id: info.id,
    name: info.name,
    api: 'openai-completions',
    provider: CODEBUDDY_PROVIDER,
    baseUrl,
    input: info.supportsImages === true ? ['text', 'image'] : ['text'],
    ...reasoningFields(info),
    cost: NO_COST,
    contextWindow: narrowedModelLimit(info.contextWindow, override?.contextWindow),
    maxTokens: narrowedModelLimit(info.maxTokens, override?.maxTokens),
  } as unknown as Model<Api>
}

/**
 * Assemble the adapter. The provider's `getModels` reads the live catalog,
 * and every model's `baseUrl` is re-resolved per read so the shim's
 * ephemeral port applies from the first snapshot after startup.
 */
export function createCodeBuddyAdapter(options: CodeBuddyAdapterOptions): CodeBuddyAdapter {
  const { shim, store, catalog, enabledModels, modelOverrides, resolveAttachments } = options
  // Fail before the provider exists rather than on the first image request:
  // the host reads these fields for every image-bearing turn.
  assertImageBudgets()

  /**
   * Memoized descriptor build.
   *
   * pi-ai's `getModel`/`getModels` are hot paths: every model resolution,
   * prepareCall and listModels reaches the provider's `getModels()`. The live
   * inputs are all stable identities between changes — the catalog array
   * (`CodeBuddyCatalog.set` replaces it), the frozen volatile overrides
   * snapshot, and the shim origin — so an unchanged lookup reuses the built
   * descriptors instead of rebuilding every model. Reading `modelOverrides()`
   * is O(1) (volatile `.get()`), and a changed snapshot invalidates the cache.
   */
  let builtModels: {
    catalog: readonly CodeBuddyModelInfo[]
    overrides: CodeBuddyModelOverrides | undefined
    baseUrl: string
    models: Model<Api>[]
  } | undefined
  const buildModels = (): Model<Api>[] => {
    // The OpenAI SDK pi-ai drives appends `/chat/completions` to baseURL,
    // so the shim's routes line up with the `/v1` prefix in place.
    const baseUrl = `${shim.baseUrl()}/v1`
    const overrides = modelOverrides?.()
    const entries = catalog.current()
    if (builtModels !== undefined
      && builtModels.catalog === entries
      && builtModels.overrides === overrides
      && builtModels.baseUrl === baseUrl) {
      return builtModels.models
    }
    const models = entries.map(info => toPiModel(info, baseUrl, overrides?.[info.id]))
    builtModels = { catalog: entries, overrides, baseUrl, models }
    return models
  }

  const base = createProvider({
    id: CODEBUDDY_PROVIDER,
    name: 'CodeBuddy CLI',
    auth: {
      apiKey: {
        name: 'CodeBuddy OAuth bearer token',
        async resolve({ credential }) {
          const apiKey = credential?.key
          return apiKey === undefined || apiKey.length === 0
            ? undefined
            : { auth: { apiKey }, source: 'CodeBuddy' }
        },
      },
    },
    models: buildModels(),
    api: openAICompletionsApi(),
  })

  // `getModels` is delegated to a live read (the reuse-catalog pattern from
  // dsh-llm-pi-ai): stream dispatch still runs through the constructed
  // provider, while the catalog answer tracks the upstream refresh.
  const provider: Provider = { ...base, getModels: () => buildModels() }

  /**
   * Build the resolved profile for the CodeBuddy route.
   *
   * It carries the resolved fields `PiAiAdapter` reads on DSH 0.3 and 0.4:
   * `modelErrors`, `configuredMaxTokens`, `piProvider`, the retry policy, and
   * the image budgets above. The empty maps are honest values — this adapter
   * reports no per-model failures and configures no output caps.
   */
  const profile: ResolvedPiAiProviderProfile = {
    provider: CODEBUDDY_PROVIDER,
    displayName: 'CodeBuddy CLI',
    streamIdleTimeoutMs: CODEBUDDY_STREAM_IDLE_TIMEOUT_MS,
    retryPolicy: resolveRetryPolicy(undefined, 'dsh-codebuddy-cli retryPolicy'),
    configuredMaxTokens: new Map(),
    // Required by DSH 0.1.5+; omitted a TypeError reaches the model selector as
    // "CodeBuddy CLI 加载失败：Cannot read properties of undefined (reading 'get')".
    modelErrors: new Map<string, string>(),
    ...REQUEST_IMAGE_BUDGETS,
    piProvider: provider,
  }

  let profiles = new Map<string, ResolvedPiAiProviderProfile>([[CODEBUDDY_PROVIDER, profile]])

  const adapter = new CodeBuddyPiAiAdapter(catalog, enabledModels, {
    profiles: () => profiles,
    auth: INERT_AUTH,
    // Resolve the shim's per-process shared secret as the OpenAI apiKey so
    // pi-ai sends it as `Authorization: Bearer <shared-secret>`. The shim
    // validates this before forwarding and resolves the real CodeBuddy token
    // itself via the store, so the secret never reaches upstream.
    resolveApiKey: async () => shim.token(),
    ...resolveAttachments === undefined ? {} : { resolveAttachments },
  })

  return {
    adapter,
    invalidate: () => {
      profiles = new Map<string, ResolvedPiAiProviderProfile>([[CODEBUDDY_PROVIDER, profile]])
    },
  }
}

/**
 * The CodeBuddy route's adapter: `PiAiAdapter` with the billing rate folded
 * into the catalog answers it returns to the DSH model pickers.
 *
 * `PiAiAdapter.listModels()` and `.resolveModel()` build their answers straight
 * from the pi-ai descriptors, which carry no billing fact, so the rate is
 * layered on here by looking the model up in the live catalog. Both overrides
 * delegate to `super` and then rewrite only the display fields, so streaming,
 * capability resolution, and effort mapping stay exactly as `dsh-llm-pi-ai`
 * implements them.
 *
 * A model missing from the catalog (an id the shim would serve but the last
 * upstream refresh did not list) falls through with its name untouched rather
 * than being dropped: catalog membership is advisory, and the seam tolerates
 * serving an unlisted id.
 */
class CodeBuddyPiAiAdapter extends PiAiAdapter {
  constructor(
    private readonly catalog: CodeBuddyCatalog,
    private readonly enabledModels: (() => readonly string[] | undefined) | undefined,
    options: ConstructorParameters<typeof PiAiAdapter>[0],
  ) {
    super(options)
  }

  /** Catalog entry for one model id, or undefined when the catalog omits it. */
  private infoFor(model: string): CodeBuddyModelInfo | undefined {
    return this.catalog.current().find(entry => entry.id === model)
  }

  /**
   * The enabled-model allowlist narrows this answer only — the *offer* surface.
   *
   * Dispatch deliberately stays whole: `resolveModel` below, the pi-ai
   * provider's own `getModels`, and the shim's `/v1/models` all keep serving
   * the complete catalog. A session already pinned to a model the user later
   * unchecked therefore keeps streaming instead of failing to resolve, and an
   * agent preset naming that id stays valid; the model simply stops being
   * offered in the pickers, which is exactly what the setting asks for.
   */
  override async listModels(provider: string): Promise<readonly LlmModelInfo[]> {
    const models = await super.listModels(provider)
    // The fallback roster is a stale placeholder and must not judge a saved
    // selection (the same rule the status document follows): serving every
    // fallback row keeps the picker consistent with the card's fallback notice
    // until the first upstream answer replaces it.
    const catalog = this.catalog.current()
    const allowed = this.catalog.meta().source === 'fallback'
      ? catalog
      : filterEnabledModels(catalog, this.enabledModels?.())
    // An id absent from the catalog is never filtered out: catalog membership
    // is advisory here, and the selection can only speak about ids it listed.
    const catalogIds = new Set(catalog.map(entry => entry.id))
    const allowedIds = new Set(allowed.map(entry => entry.id))
    return models
      .filter(model => !catalogIds.has(model.id) || allowedIds.has(model.id))
      .map(model => {
        const info = this.infoFor(model.id)
        if (info === undefined) return model
        return { ...model, name: withCatalogDisplay(model.name, info) }
      })
  }

  override async resolveModel(provider: string, model: string, signal?: AbortSignal): Promise<LlmResolvedModelInfo> {
    const resolved = await super.resolveModel(provider, model, signal)
    const info = this.infoFor(model)
    if (info === undefined) return resolved
    return { ...resolved, name: withCatalogDisplay(resolved.name, info) }
  }
}
