/**
 * Refresh loop for the upstream model catalog.
 *
 * The catalog used to be fetched exactly once at startup. A single failed fetch
 * — an expired token at boot, a transient upstream error, or simply starting
 * signed out — left the bundled static roster in place until the next host
 * restart, and nothing ever noticed the upstream roster changing underneath a
 * running host. That is the "models stay stale until I restart" half of #18.
 *
 * This loop keeps the catalog honest:
 *
 * - a successful fetch is followed by another one after `refreshIntervalMs`;
 * - a failed fetch retries with capped exponential backoff;
 * - "no credential to fetch with" is idle, not a failure: it retries at the
 *   base interval without logging or backing off;
 * - `refresh()` is a single-flight manual trigger the card's button uses.
 *
 * Timers are injected so the behavior is testable without waiting real
 * minutes; production uses `setTimeout` / `clearTimeout`.
 *
 * @module dsh-codebuddy-cli/catalog-refresh
 */

import type { CodeBuddyModelInfo } from './catalog.ts'

/** Timer primitives the loop needs. */
export interface CatalogRefreshTimers {
  /** Schedule one callback. */
  set: (callback: () => void, delayMs: number) => unknown
  /** Cancel a callback returned by {@link CatalogRefreshTimers.set}. */
  clear: (handle: unknown) => void
}

/** Constructor options. */
export interface CatalogRefreshLoopOptions {
  /**
   * Fetch the upstream catalog once. Resolve `undefined` when no credential is
   * available (signed out): that is not a failure and schedules the next check
   * at the base interval.
   */
  fetch: () => Promise<readonly CodeBuddyModelInfo[] | undefined>
  /** Apply one successful answer. */
  apply: (models: readonly CodeBuddyModelInfo[], fetchedAt: number) => void
  /** Report a failed attempt; `attempt` is the consecutive-failure count. */
  onError?: (error: unknown, attempt: number) => void
  /** Clock, defaulting to `Date.now`. */
  now?: () => number
  /** Timer primitives, defaulting to the global timer functions. */
  timers?: CatalogRefreshTimers
  /** First retry delay after a failure; doubles per consecutive failure. */
  retryBaseMs?: number
  /** Cap of the retry delay. */
  retryMaxMs?: number
  /** How long after a success the next refresh is due. */
  refreshIntervalMs?: number
}

/** The running loop. */
export interface CatalogRefreshLoop {
  /**
   * Fetch now. Concurrent callers share the attempt already in flight (the
   * card's button cannot stack upstream requests). Resolves to whether the
   * attempt produced an upstream catalog.
   */
  refresh: () => Promise<boolean>
  /** Stop scheduling and ignore a late answer from an in-flight fetch. */
  stop: () => void
  /** Message of the most recent failure, cleared by the next success. */
  lastError: () => string | undefined
}

/**
 * Build the loop. It starts idle: call {@link CatalogRefreshLoop.refresh} to
 * begin, which is what `apply` does after the provider is registered.
 *
 * @param options - fetch/apply callbacks and tunables.
 * @returns the loop handle.
 */
export function createCatalogRefreshLoop(options: CatalogRefreshLoopOptions): CatalogRefreshLoop {
  const {
    fetch,
    apply,
    onError,
    now = Date.now,
    timers = {
      set: (callback, delayMs) => setTimeout(callback, delayMs),
      clear: handle => { clearTimeout(handle as ReturnType<typeof setTimeout>) },
    },
    retryBaseMs = 30_000,
    retryMaxMs = 5 * 60_000,
    refreshIntervalMs = 10 * 60_000,
  } = options

  let stopped = false
  let timer: unknown
  let failures = 0
  let lastErrorMessage: string | undefined
  let inflight: Promise<boolean> | undefined

  const cancelTimer = (): void => {
    if (timer === undefined) return
    timers.clear(timer)
    timer = undefined
  }

  const schedule = (delayMs: number): void => {
    if (stopped) return
    cancelTimer()
    timer = timers.set(() => {
      timer = undefined
      void refresh()
    }, delayMs)
  }

  const refresh = (): Promise<boolean> => {
    if (stopped) return Promise.resolve(false)
    if (inflight !== undefined) return inflight
    // A manual refresh replaces the pending attempt rather than racing it.
    cancelTimer()
    inflight = (async (): Promise<boolean> => {
      try {
        const models = await fetch()
        if (stopped) return false
        if (models === undefined) {
          // Signed out: nothing to fetch, and not an error. Check again soon;
          // a manual refresh from the card also runs immediately.
          failures = 0
          lastErrorMessage = undefined
          schedule(retryBaseMs)
          return false
        }
        apply(models, now())
        failures = 0
        lastErrorMessage = undefined
        schedule(refreshIntervalMs)
        return true
      } catch (error: unknown) {
        if (stopped) return false
        failures += 1
        lastErrorMessage = error instanceof Error ? error.message : String(error)
        onError?.(error, failures)
        // Cap the exponent as well as the delay: a long outage must not turn
        // into `2 ** 500`.
        const delayMs = Math.min(retryBaseMs * 2 ** Math.min(failures - 1, 10), retryMaxMs)
        schedule(delayMs)
        return false
      } finally {
        inflight = undefined
      }
    })()
    return inflight
  }

  return {
    refresh,
    stop: () => {
      stopped = true
      cancelTimer()
    },
    lastError: () => lastErrorMessage,
  }
}
