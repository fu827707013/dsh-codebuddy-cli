/**
 * CodeBuddy model catalog: a static fallback list captured from the live
 * endpoint, replaced by the upstream's dynamic answer once it loads.
 *
 * The live `console/enterprises/personal/models` answer is authoritative. This
 * fallback exists only so the provider has a usable catalog while the first
 * fetch is in flight, when the machine is offline, or when the upstream call
 * fails. It is refreshed against the live `cli` roster on each plugin release;
 * never treat it as the source of truth for which models the installed CLI
 * currently offers.
 *
 * @module dsh-codebuddy-cli/catalog
 */

import type { CodeBuddyUpstreamModel } from './upstream.ts'
import type { CodeBuddyCatalogSource } from './status-paths.ts'

/** One model entry the adapter exposes. */
export type CodeBuddyModelInfo = CodeBuddyUpstreamModel

/**
 * Static CLI models observed on the CN endpoint (re-verified against the live
 * catalog 2026-12-14, including the thinking-effort and billing metadata). The
 * upstream refresh replaces this list at startup; it exists so the provider
 * registers with a usable catalog even while the first fetch is in flight or
 * offline.
 *
 * The list tracks the `cli` agent's model roster exactly: the 18 models the
 * installed CodeBuddy CLI offers. Reasoning metadata is taken verbatim from the
 * live endpoint — each model's supported effort set and whether thinking can be
 * disabled — and the `free` flag follows the upstream `x0.00` credits marker.
 */
export const FALLBACK_CODEBUDDY_MODELS: readonly CodeBuddyModelInfo[] = [
  // Old-form reasoning rows (`{effort, summary}`, no `supportedEfforts`): the
  // upstream declares a default effort but no explicit ladder. That is not a
  // refusal of other levels — the endpoint accepts the whole standard ladder
  // for these rows, and the official CLI gates only on `supportsReasoning`
  // before applying its global effort setting — so the adapter offers the full
  // standard ladder and most of these models reject `off`.
  { id: 'auto', name: 'Auto', contextWindow: 256_000, maxTokens: 32_000, supportsImages: true, reasoning: { supports: true, onlyReasoning: true, defaultEffort: 'high', canDisableThinking: false }, billing: { free: false } },
  // New-form reasoning rows (explicit `supportedEfforts` and `canDisableThinking`).
  { id: 'hy4std', name: 'Hy4', contextWindow: 960_000, maxTokens: 64_000, supportsImages: true, reasoning: { supports: true, onlyReasoning: true, supportedEfforts: ['high'], defaultEffort: 'high', canDisableThinking: false }, billing: { credits: 'x0.29 credits', free: false } },
  { id: 'hy4flash-free', name: 'Hy4 flash', contextWindow: 960_000, maxTokens: 64_000, supportsImages: true, reasoning: { supports: true, onlyReasoning: true, supportedEfforts: ['high'], defaultEffort: 'high', canDisableThinking: false }, billing: { credits: 'x0.00', badges: ['限时免费'], free: true } },
  { id: 'hy4flash', name: 'Hy4 flash', contextWindow: 960_000, maxTokens: 64_000, supportsImages: true, reasoning: { supports: true, onlyReasoning: true, supportedEfforts: ['high'], defaultEffort: 'high', canDisableThinking: false }, billing: { credits: 'x0.03', free: false } },
  { id: 'minimax-m4', name: 'MiniMax-M4', contextWindow: 1_000_000, maxTokens: 128_000, supportsImages: true, reasoning: { supports: true, onlyReasoning: true, supportedEfforts: ['low', 'medium', 'high', 'xhigh', 'max'], defaultEffort: 'high', canDisableThinking: false }, billing: { credits: 'x0.35 credits', free: false } },
  { id: 'deepseek-v4.1-flash', name: 'DeepSeek-V4.1-Flash', contextWindow: 1_000_000, maxTokens: 128_000, supportsImages: true, reasoning: { supports: true, onlyReasoning: true, supportedEfforts: ['low', 'high', 'max'], defaultEffort: 'high', canDisableThinking: true }, billing: { credits: 'x0.11 credits', free: false } },
  { id: 'glm-5.4', name: 'GLM-5.4', contextWindow: 1_000_000, maxTokens: 32_768, supportsImages: true, reasoning: { supports: true, onlyReasoning: true, supportedEfforts: ['low', 'high', 'max'], defaultEffort: 'high', canDisableThinking: true }, billing: { credits: 'x0.69', free: false } },
  { id: 'glm-5.3', name: 'GLM-5.3', contextWindow: 1_000_000, maxTokens: 64_000, supportsImages: true, reasoning: { supports: true, onlyReasoning: true, supportedEfforts: ['low', 'high', 'max'], defaultEffort: 'high', canDisableThinking: false }, billing: { credits: 'x0.69', free: false } },
  { id: 'glm-5.3-flash', name: 'GLM-5.3-Flash', contextWindow: 1_000_000, maxTokens: 131_072, supportsImages: true, reasoning: { supports: true, onlyReasoning: true, supportedEfforts: ['low', 'high', 'max'], defaultEffort: 'high', canDisableThinking: false }, billing: { credits: 'x0.08', free: false } },
  { id: 'glm-5.2', name: 'GLM-5.2', contextWindow: 1_000_000, maxTokens: 64_000, supportsImages: true, reasoning: { supports: true, onlyReasoning: true, supportedEfforts: ['high', 'xhigh'], defaultEffort: 'high', canDisableThinking: true }, billing: { credits: 'x0.79 credits', badges: ['夜间折扣'], free: false } },
  { id: 'kimi-k3.1-pro', name: 'Kimi-K3.1-Pro', contextWindow: 1_000_000, maxTokens: 32_000, supportsImages: true, reasoning: { supports: true, onlyReasoning: true, supportedEfforts: ['low', 'high', 'max'], defaultEffort: 'high', canDisableThinking: false }, billing: { credits: 'x0.97 credits', free: false } },
  { id: 'kimi-k3-1', name: 'Kimi-K3', contextWindow: 1_000_000, maxTokens: 32_000, supportsImages: true, reasoning: { supports: true, onlyReasoning: true, supportedEfforts: ['low', 'high', 'max'], defaultEffort: 'high', canDisableThinking: true }, billing: { credits: 'x1.62 credits', free: false } },
  { id: 'kimi-k2.8-preview', name: 'Kimi-K2.8-Preview', contextWindow: 1_000_000, maxTokens: 64_000, supportsImages: true, reasoning: { supports: true, onlyReasoning: true, supportedEfforts: ['low', 'high', 'max'], defaultEffort: 'high', canDisableThinking: true }, billing: { credits: 'x0.77 credits', free: false } },
  { id: 'space-bunny', name: 'Space-Bunny', contextWindow: 1_000_000, maxTokens: 128_000, supportsImages: true, reasoning: { supports: true, onlyReasoning: true, supportedEfforts: ['low', 'medium', 'high', 'xhigh', 'max'], defaultEffort: 'max', canDisableThinking: false }, billing: { credits: 'x0.08 credits', free: false } },
  { id: 'minimax-m3.1-flash', name: 'MiniMax-M3.1-Flash', contextWindow: 1_000_000, maxTokens: 128_000, supportsImages: true, reasoning: { supports: true, onlyReasoning: true, supportedEfforts: ['low', 'medium', 'high', 'xhigh', 'max'], defaultEffort: 'max', canDisableThinking: false }, billing: { credits: 'x0.08 credits', free: false } },
  { id: 'deepseek-v4-pro', name: 'DeepSeek-V4-Pro', contextWindow: 1_000_000, maxTokens: 128_000, supportsImages: true, reasoning: { supports: true, onlyReasoning: true, supportedEfforts: ['high', 'xhigh'], defaultEffort: 'high', canDisableThinking: true }, billing: { credits: 'x0.51 credits', free: false } },
  { id: 'step-5', name: 'Step-5', contextWindow: 1_000_000, maxTokens: 64_000, supportsImages: true, reasoning: { supports: true, onlyReasoning: true, supportedEfforts: ['low', 'medium', 'high'], defaultEffort: 'high', canDisableThinking: false }, billing: { credits: 'x0.33 credits', free: false } },
  { id: 'mimo-v2.6-pro', name: 'Xiaomi MiMo-V2.6-Pro', contextWindow: 1_000_000, maxTokens: 128_000, supportsImages: true, reasoning: { supports: true, onlyReasoning: true, defaultEffort: 'high', canDisableThinking: false }, billing: { credits: 'x0.13 credits', free: false } },
]

/** Mutable catalog shared by the shim's `/v1/models` and the adapter. */
export class CodeBuddyCatalog {
  private models: readonly CodeBuddyModelInfo[] = FALLBACK_CODEBUDDY_MODELS
  private source: CodeBuddyCatalogSource = 'fallback'
  private fetchedAtMs: number | undefined

  /** Current entries; the fallback list until the upstream answer lands. */
  current(): readonly CodeBuddyModelInfo[] {
    return this.models
  }

  /**
   * Replace the list with an upstream answer; callers invalidate their adapter
   * snapshot after this.
   *
   * @param models - the upstream roster.
   * @param fetchedAt - when the answer landed, for the status document's
   * catalog provenance. Defaults to now.
   */
  set(models: readonly CodeBuddyModelInfo[], fetchedAt = Date.now()): void {
    this.models = [...models]
    this.source = 'upstream'
    this.fetchedAtMs = fetchedAt
  }

  /**
   * Where the current entries came from, and when upstream last answered.
   *
   * A fallback catalog has no fetch time to report: it was built into the
   * package, not fetched by this process.
   */
  meta(): CodeBuddyCatalogMeta {
    return this.fetchedAtMs === undefined
      ? { source: this.source }
      : { source: this.source, fetchedAt: this.fetchedAtMs }
  }
}

/** Provenance of the catalog the status document describes. */
export interface CodeBuddyCatalogMeta {
  readonly source: CodeBuddyCatalogSource
  /** Epoch ms of the last successful upstream fetch; absent for the fallback. */
  readonly fetchedAt?: number
}

/**
 * Narrow a catalog to the user's enabled selection.
 *
 * The selection is an allowlist of model ids kept in this plugin's settings
 * section (`enabledModels`). Exactly two states mean "everything": an absent
 * list (the out-of-the-box default, so an untouched install keeps serving the
 * whole roster) and an empty list (the card writes this for "every row checked";
 * an empty picker would have nothing to select, which is the one state the
 * card cannot mean deliberately).
 *
 * Ids in the selection that the catalog does not carry are ignored rather than
 * failing: the upstream roster changes under a stored selection, and a
 * retired id must not invalidate the rest of the list. A selection that matches
 * nothing at all yields an empty answer — NOT the whole catalog. Widening a
 * fully stale selection to every row silently checks models the user never
 * picked and makes an old allowlist look like "no restriction" (#18); the
 * status document reports the unmatched ids so the card can ask the user to
 * re-pick instead.
 *
 * @param models - the full catalog as the upstream (or the fallback) describes it.
 * @param enabled - the allowlist of model ids, or undefined for no restriction.
 * @returns the models the picker should offer, in catalog order.
 */
export function filterEnabledModels(
  models: readonly CodeBuddyModelInfo[],
  enabled: readonly string[] | undefined,
): readonly CodeBuddyModelInfo[] {
  if (enabled === undefined || enabled.length === 0) return models
  const allow = new Set(enabled)
  return models.filter(model => allow.has(model.id))
}
