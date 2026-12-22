/**
 * Daily auto-check-in: the pure due rule and the run loop.
 *
 * The host cannot rely on the browser half being open at the chosen minute, so
 * the scheduler lives here: a one-minute tick reads the stored preference and
 * runs the check-in itself when the local clock has passed the configured time
 * and no account has been checked in today yet. Upstream check-in is
 * idempotent, so a run that overlaps a manual click records `already` rather
 * than failing.
 *
 * @module dsh-codebuddy-cli/auto-check-in
 */

import type { AccountStore, AccountSummary } from './account-store.ts'
import type { CodeBuddyCheckInOutcome } from './status-paths.ts'

/** The stored preference, mirrored from the settings document. */
export interface AutoCheckInPreference {
  enabled: boolean
  /** Local wall-clock `HH:mm`. */
  time: string
}

/** Local calendar date as `YYYY-MM-DD`, matching the card's "checked in today" read. */
export function localDateKey(now = new Date()): string {
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}

/** Minutes since local midnight, undefined when the stored time is malformed. */
function minutesOf(time: string): number | undefined {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/u.exec(time)
  if (match === null) return undefined
  return Number(match[1]) * 60 + Number(match[2])
}

/**
 * Whether the scheduler should fire now.
 *
 * Fires when the preference is on, the time parses, the local clock has reached
 * the configured minute, and today is not already the day of the previous run.
 * The day guard is what makes a failing upstream try once per day instead of
 * every minute; a later DSH launch on the same day still catches up because the
 * guard lives in memory, not on disk.
 */
export function isAutoCheckInDue(
  preference: AutoCheckInPreference,
  now: Date,
  lastRunDate: string | undefined,
): boolean {
  if (!preference.enabled) return false
  const target = minutesOf(preference.time)
  if (target === undefined) return false
  if (localDateKey(now) === lastRunDate) return false
  return now.getHours() * 60 + now.getMinutes() >= target
}

/** Whether a stored record already means "checked in today". */
export function checkedInOn(record: AccountSummary['lastCheckIn'], date: string): boolean {
  return record !== undefined
    && record.date === date
    && (record.result === 'ok' || record.result === 'already')
}

/** Counts of one scheduler run, for the log line only. */
export interface AutoCheckInRun {
  attempted: number
  ok: number
  already: number
  failed: number
  skipped: number
}

/** What the scheduler needs from the host, injected so the run is testable. */
export interface AutoCheckInDeps {
  accountStore: AccountStore
  checkIn: (credential: import('./auth.ts').CodeBuddyCredential) => Promise<CodeBuddyCheckInOutcome>
  checkInAccount?: (summary: AccountSummary) => Promise<CodeBuddyCheckInOutcome>
  dateFor?: (summary: AccountSummary, now: Date) => string
}

/**
 * Check in every stored account that has not been checked in today.
 *
 * Accounts whose stored record already says `ok`/`already` for today are
 * skipped without an upstream call. A failure on one account does not stop the
 * others: each is attempted independently and the run reports the counts.
 */
export async function runAutoCheckIn(
  deps: AutoCheckInDeps,
  now = new Date(),
): Promise<AutoCheckInRun> {
  const today = localDateKey(now)
  const run: AutoCheckInRun = { attempted: 0, ok: 0, already: 0, failed: 0, skipped: 0 }
  let summaries: readonly AccountSummary[]
  try {
    summaries = await deps.accountStore.summaries()
  } catch {
    return run
  }
  for (const summary of summaries) {
    const accountDay = deps.dateFor?.(summary, now) ?? today
    if (checkedInOn(summary.lastCheckIn, accountDay)) {
      run.skipped += 1
      continue
    }
    const credential = await deps.accountStore.credentialFor(summary.id)
    if (credential === undefined && !deps.checkInAccount) {
      run.skipped += 1
      continue
    }
    run.attempted += 1
    try {
      const outcome = deps.checkInAccount ? await deps.checkInAccount(summary) : await deps.checkIn(credential!)
      await deps.accountStore.recordCheckIn(summary.id, accountDay, outcome.status)
      if (outcome.status === 'ok') run.ok += 1
      else if (outcome.status === 'already') run.already += 1
      else run.failed += 1
    } catch {
      run.failed += 1
    }
  }
  return run
}
