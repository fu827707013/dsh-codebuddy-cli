import { createHash } from 'node:crypto'

export interface DailyState {
  day: string
  account: string
  outcome: string
  retryAt: number
  attempts: number
}
export const beijingDay = (now: number): string => new Date(now + 8 * 3600_000).toISOString().slice(0, 10)
export const accountKey = (id: string): string => createHash('sha256').update(id).digest('hex').slice(0, 24)
export interface CheckinDependencies {
  account(): Promise<string | undefined>
  read(): Promise<DailyState | undefined>
  write(state: DailyState): Promise<void>
  status(): Promise<{ checkedIn: boolean; didCheckedIn: boolean; enabled: boolean }>
  claim(): Promise<{ claimed: boolean; code: number }>
  now?(): number
}
/** Single-flight, disk-backed guard. Always reconcile server state before a write. */
export function createDailyCheckin(deps: CheckinDependencies) {
  let inflight: Promise<DailyState | undefined> | undefined
  const run = async (): Promise<DailyState | undefined> => {
    const now = deps.now?.() ?? Date.now()
    const identity = await deps.account()
    if (identity === undefined) return undefined
    const account = accountKey(identity)
    const day = beijingDay(now)
    const stored = await deps.read()
    if (stored?.day === day && stored.account === account
      && (['claimed', 'already', 'device-already'].includes(stored.outcome) || now < stored.retryAt)) return stored
    const attempts = stored?.day === day && stored.account === account ? stored.attempts + 1 : 1
    let outcome = 'failed'
    try {
      const status = await deps.status()
      if (status.checkedIn) outcome = 'already'
      else if (status.didCheckedIn) outcome = 'device-already'
      else if (!status.enabled) outcome = 'disabled'
      else {
        const claim = await deps.claim()
        if (claim.claimed) outcome = 'claimed'
        else if (claim.code === 9095) outcome = 'device-already'
      }
    } catch { /* Never expose an auth-bearing upstream error in the public status. */ }
    const state = { day, account, outcome, attempts,
      retryAt: now + Math.min(3600_000, 300_000 * 2 ** Math.min(attempts - 1, 4)) }
    await deps.write(state)
    return state
  }
  return {
    run(): Promise<DailyState | undefined> {
      if (inflight) return inflight
      inflight = run().finally(() => { inflight = undefined })
      return inflight
    },
  }
}
