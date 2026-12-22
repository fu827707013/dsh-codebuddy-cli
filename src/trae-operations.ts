import type { TraeQuotaSnapshot } from '../vendor/trae/src/trae-sse.ts'
import { beijingDay } from './trae-checkin.ts'

/**
 * Locally persisted counter of TRAE chat operations for one account.
 *
 * TRAE's consumer quota is an operation count (e.g. 58 free calls per day),
 * not the credit balance `pay/web_user_ent_usage` reports. The only public
 * source of the real quota is the `event:error` frame (code 4031) whose
 * `extra` carries `quota`/`used`/`dimension`/`next_flash`; until it is
 * observed we only know how many calls DSH itself accepted.
 */
export interface TraeOperationState {
  /** Beijing day (YYYY-MM-DD) the fallback counter `used` belongs to. */
  day: string
  /** Calls accepted by TRAE in the current window, as counted locally. */
  used: number
  /** Operation quota learned from a 4031 error frame. */
  quota?: number
  /** Quota window name from the error frame (daily / weekly / monthly). */
  dimension?: string
  /** Epoch ms of the window reset from the error frame's `next_flash`. */
  resetsAtMs?: number
}

/** Public shape exposed on the plugin status document. */
export interface TraeOperationsView {
  used: number
  quota?: number
  remaining?: number
  resetsAtMs?: number
  dimension?: string
}

function whole(value: number): number {
  return Number.isFinite(value) && value > 0 ? Math.floor(value) : 0
}

/**
 * Bring a stored state to "now": reset the counter when the learned window
 * ended, or (when no reset instant is known) when the Beijing day changed.
 * The learned quota survives the reset so the next window starts with a
 * remaining count instead of blanking out.
 */
function normalized(state: TraeOperationState | undefined, nowMs: number): TraeOperationState {
  const day = beijingDay(nowMs)
  if (state === undefined) return { day, used: 0 }
  const quota = state.quota === undefined ? {} : { quota: state.quota }
  const dimension = state.dimension === undefined ? {} : { dimension: state.dimension }
  if (state.resetsAtMs !== undefined) {
    if (nowMs < state.resetsAtMs) return { ...state, day, used: whole(state.used) }
    return { day, used: 0, ...quota, ...dimension }
  }
  if (state.day !== day) return { day, used: 0, ...quota, ...dimension }
  return { ...state, day, used: whole(state.used) }
}

/**
 * Account for one accepted chat call. Only call this once TRAE has accepted
 * the request (a refusal such as 4031 does not consume quota).
 */
export function recordTraeCall(state: TraeOperationState | undefined, nowMs: number): TraeOperationState {
  const next = normalized(state, nowMs)
  return { ...next, used: next.used + 1 }
}

/** Merge quota facts from a TRAE `event:error` frame (code 4031). */
export function recordTraeQuota(
  state: TraeOperationState | undefined,
  snapshot: TraeQuotaSnapshot,
  nowMs: number,
): TraeOperationState {
  const next = normalized(state, nowMs)
  const upstreamUsed = snapshot.used === undefined ? undefined : whole(snapshot.used)
  const used = upstreamUsed === undefined ? next.used : Math.max(next.used, upstreamUsed)
  const quota = snapshot.quota !== undefined ? whole(snapshot.quota) : next.quota
  const dimension = snapshot.dimension ?? next.dimension
  let resetsAtMs = snapshot.resetsAtMs ?? next.resetsAtMs
  if (resetsAtMs !== undefined && resetsAtMs <= nowMs) resetsAtMs = undefined
  return {
    day: next.day,
    used,
    ...quota === undefined ? {} : { quota },
    ...dimension === undefined ? {} : { dimension },
    ...resetsAtMs === undefined ? {} : { resetsAtMs },
  }
}

/** What the status document and the composer dock show for this account. */
export function viewTraeOperations(
  state: TraeOperationState | undefined,
  nowMs: number,
): TraeOperationsView {
  const next = normalized(state, nowMs)
  const view: TraeOperationsView = { used: next.used }
  if (next.quota !== undefined) {
    view.quota = next.quota
    view.remaining = Math.max(0, next.quota - next.used)
  }
  if (next.resetsAtMs !== undefined) view.resetsAtMs = next.resetsAtMs
  if (next.dimension !== undefined) view.dimension = next.dimension
  return view
}
