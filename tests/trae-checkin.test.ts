import { describe, it, expect, vi } from 'vitest'
import { beijingDay, createDailyCheckin, type DailyState } from '../src/trae-checkin.ts'
import { traeCredits } from '../src/trae-integration.ts'

describe('TRAE daily check-in', () => {
  it('uses Beijing midnight independently of the machine timezone', () => {
    expect(beijingDay(Date.parse('2026-12-15T15:59:59Z'))).toBe('2026-12-15')
    expect(beijingDay(Date.parse('2026-12-15T16:00:00Z'))).toBe('2026-12-16')
  })
  const setup = () => {
    let stored: DailyState | undefined
    let now = Date.parse('2026-12-15T08:00:00Z')
    let account: string | undefined = 'one'
    const deps = {
      account: async () => account, now: () => now,
      read: async () => stored, write: async (s: DailyState) => { stored = s },
      status: vi.fn(async () => ({ checkedIn: false, didCheckedIn: false, enabled: true })),
      claim: vi.fn(async () => ({ claimed: true, code: 0 })),
    }
    return { deps, setNow: (n: number) => { now = n }, setAccount: (a: string | undefined) => { account = a } }
  }
  it('coalesces clicks and remembers a success after a process restart', async () => {
    const { deps } = setup()
    const daily = createDailyCheckin(deps)
    await Promise.all([daily.run(), daily.run(), daily.run()])
    await createDailyCheckin(deps).run()
    expect(deps.claim).toHaveBeenCalledTimes(1)
  })
  it('reconciles existing server reward without a claim', async () => {
    const { deps } = setup()
    deps.status.mockResolvedValue({ checkedIn: true, didCheckedIn: false, enabled: true })
    expect((await createDailyCheckin(deps).run())?.outcome).toBe('already')
    expect(deps.claim).not.toHaveBeenCalled()
  })
  it('does not retry a device restriction or disguise it as reward granted', async () => {
    const { deps } = setup()
    deps.claim.mockResolvedValue({ claimed: false, code: 9095 })
    expect((await createDailyCheckin(deps).run())?.outcome).toBe('device-already')
    await createDailyCheckin(deps).run()
    expect(deps.claim).toHaveBeenCalledTimes(1)
  })
  it('backs off network failures, then reconciles server status before retry', async () => {
    const { deps, setNow } = setup()
    deps.claim.mockRejectedValueOnce(new Error('connection lost after submission'))
    expect((await createDailyCheckin(deps).run())?.outcome).toBe('failed')
    await createDailyCheckin(deps).run()
    expect(deps.claim).toHaveBeenCalledTimes(1)
    setNow(Date.parse('2026-12-15T08:06:00Z'))
    deps.status.mockResolvedValue({ checkedIn: true, didCheckedIn: false, enabled: true })
    expect((await createDailyCheckin(deps).run())?.outcome).toBe('already')
    expect(deps.claim).toHaveBeenCalledTimes(1)
  })
  it('makes the next Beijing day and a different account eligible', async () => {
    const { deps, setNow, setAccount } = setup()
    await createDailyCheckin(deps).run()
    setAccount('two'); await createDailyCheckin(deps).run()
    setNow(Date.parse('2026-12-15T16:00:00Z')); await createDailyCheckin(deps).run()
    expect(deps.claim).toHaveBeenCalledTimes(3)
  })
  it('does nothing without a login', async () => {
    const { deps, setAccount } = setup()
    setAccount(undefined)
    expect(await createDailyCheckin(deps).run()).toBeUndefined()
    expect(deps.status).not.toHaveBeenCalled()
  })
})
describe('TRAE balances', () => {
  it('maps real balances and expiry without inventing daily usage', () => {
    const credits = traeCredits({ isCreditsBilling: true, isDollarUsageBilling: false,
      isPayFreshman: false, inTrial: false, trialEndTimeMs: 0,
      summary: { totalAmount: 100, consumedAmount: 25, consumptionRatio: 0.25 },
      packs: [{ displayDesc: '签到积分', entitlementId: 'reward', endTimeMs: 2000, currency: 0,
        creditsLimit: 100, consumedCredits: 25 }] }, 1000)
    expect(credits.total).toBe(75)
    expect(credits.accounts[0]).toMatchObject({ remain: 75, used: 25, expiringSoon: true, expired: false })
  })
})
