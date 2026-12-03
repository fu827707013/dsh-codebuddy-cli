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
 * Image-request budgets at the dsh-llm-pi-ai defaults; the profile type made
 * them required in 0.1.1-rc.2. They bound requests to models whose catalog
 * entry declares `supportsImages`; text-only models never receive images.
 */
const REQUEST_IMAGE_BUDGETS = {
  maxRequestImageBytes: 20_971_520,
  requestImagePixelBudget: 4_194_304,
  requestImageMaxBytes: 1_048_576,
} as const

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
   * Read the user's per-model local context caps at call time, keyed by model id.
   * Read live for the same reason as {@link enabledModels}: a cap edited in the
   * card applies to the next picker read. See {@link downwardContextWindow} —
   * a cap only ever narrows a model, and it only moves the harness's own
   * compaction thresholds.
   */
  contextWindows?: () => Readonly<Record<string, number>> | undefined
  /**
   * Read per-model caps fixed by the plugin config (`modelOverrides`).
   * Precedence over {@link contextWindows}: the config field is the settings
   * document's own value, while the cap file backs the card's editor.
   */
  modelOverrides?: () => Readonly<Record<string, number>> | undefined
  /** Resolve the durable attachment service at request time, when present. */
  resolveAttachments?: () => AttachmentStore | undefined
}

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
 * Apply a stored local cap to a model's declared context length.
 *
 * Only a *smaller* number wins. The upstream length is what CodeBuddy itself
 * accepts, so a stored value above it could never be honored and would only lie
 * to the host: the harness would size requests and compaction thresholds for a
 * context the route rejects. Nonsense values (zero, negative, fractional, NaN)
 * are ignored the same way.
 *
 * The winning number reaches the harness as the model's `contextWindow`, which
 * is what its compaction thresholds derive from — it changes no upstream
 * behavior.
 */
export function downwardContextWindow(upstream: number, requested: number | undefined): number {
  if (requested === undefined) return upstream
  if (!Number.isSafeInteger(requested) || requested <= 0) return upstream
  return requested < upstream ? requested : upstream
}

/** Build one pi-ai model descriptor pointing at the loopback shim. */
function toPiModel(
  info: CodeBuddyModelInfo,
  baseUrl: string,
  contextWindows?: Readonly<Record<string, number>>,
  overrides?: Readonly<Record<string, number>>,
): Model<Api> {
  return {
    id: info.id,
    name: info.name,
    api: 'openai-completions',
    provider: CODEBUDDY_PROVIDER,
    baseUrl,
    input: info.supportsImages === true ? ['text', 'image'] : ['text'],
    ...reasoningFields(info),
    cost: NO_COST,
    contextWindow: downwardContextWindow(info.contextWindow, overrides?.[info.id] ?? contextWindows?.[info.id]),
    maxTokens: info.maxTokens,
  } as unknown as Model<Api>
}

/**
 * Assemble the adapter. The provider's `getModels` reads the live catalog,
 * and every model's `baseUrl` is re-resolved per read so the shim's
 * ephemeral port applies from the first snapshot after startup.
 */
export function createCodeBuddyAdapter(options: CodeBuddyAdapterOptions): CodeBuddyAdapter {
  const { shim, store, catalog, enabledModels, resolveAttachments, contextWindows, modelOverrides } = options

  const buildModels = (): Model<Api>[] => {
    // The OpenAI SDK pi-ai drives appends `/chat/completions` to baseURL,
    // so the shim's routes line up with the `/v1` prefix in place.
    const baseUrl = `${shim.baseUrl()}/v1`
    // Read the caps per build, not once: `getModels` is the live read the picker
    // and the compaction thresholds both go through, so an edit lands there.
    const caps = contextWindows?.()
    // The config overrides are read live for the same reason as the caps below.
    const overrides = modelOverrides?.()
    return catalog.current().map(info => toPiModel(info, baseUrl, caps, overrides))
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
   * The object is a deliberate superset of both supported `llm-pi-ai` shapes:
   *
   * - **DSH 0.1.2 era** — `configuredMaxTokens`, `piProvider`, the image
   *   budgets, and the retry policy; no per-model failure map.
   * - **DSH 0.1.5+** — additionally requires `modelErrors`, and reads it with
   *   `profile.modelErrors.get(model)` inside `modelOf` before every model
   *   lookup.
   *
   * Supplying every field is the one shape that works against both hosts. The
   * object is built separately from its typed binding because the *installed*
   * type declares only one of the two variants: a literal naming a field the
   * local version does not know is a compile error, so the superset is built
   * first and then bound through the compatibility cast below. The empty map is
   * the honest value either way — this adapter reports no per-model failures,
   * and an older host ignores the field completely.
   */
  const profileFields = {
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
  // The cast is the compatibility seam: `profileFields` is a superset of each
  // supported declaration, so it satisfies whichever one is installed.
  const profile = profileFields as unknown as ResolvedPiAiProviderProfile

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
    const allowed = filterEnabledModels(this.catalog.current(), this.enabledModels?.())
    // An id absent from the catalog is never filtered out: catalog membership
    // is advisory here, and the selection can only speak about ids it listed.
    const catalogIds = new Set(this.catalog.current().map(entry => entry.id))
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
