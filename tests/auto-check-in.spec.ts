import { describe, expect, it } from 'vitest'
import {
  checkedInOn,
  isAutoCheckInDue,
  localDateKey,
  runAutoCheckIn,
} from '../src/auto-check-in.ts'
import type { AccountStore } from '../src/account-store.ts'
import type { CodeBuddyCredential } from '../src/auth.ts'
import type { CodeBuddyCheckInOutcome } from '../src/status-paths.ts'

const preference = (enabled: boolean, time: string) => ({ enabled, time })

describe('the auto-check-in due rule', () => {
  it('never fires while the preference is off', () => {
    expect(isAutoCheckInDue(preference(false, '09:00'), new Date('2026-12-03T23:00:00'), undefined))
      .toBe(false)
  })

  it('waits for the configured minute', () => {
    expect(isAutoCheckInDue(preference(true, '09:00'), new Date('2026-12-03T08:59:00'), undefined))
      .toBe(false)
    expect(isAutoCheckInDue(preference(true, '09:00'), new Date('2026-12-03T09:00:00'), undefined))
      .toBe(true)
  })

  it('catches up later the same day', () => {
    // A closed app misses the minute; the next launch of that day still runs it.
    expect(isAutoCheckInDue(preference(true, '09:00'), new Date('2026-12-03T21:30:00'), undefined))
      .toBe(true)
  })

  it('fires at most once per day', () => {
    expect(isAutoCheckInDue(preference(true, '09:00'), new Date('2026-12-03T21:30:00'), '2026-12-03'))
      .toBe(false)
    expect(isAutoCheckInDue(preference(true, '09:00'), new Date('2026-12-04T09:01:00'), '2026-12-03'))
      .toBe(true)
  })

  it('ignores a malformed stored time', () => {
    expect(isAutoCheckInDue(preference(true, '9:5'), new Date('2026-12-03T21:30:00'), undefined))
      .toBe(false)
    expect(isAutoCheckInDue(preference(true, '24:00'), new Date('2026-12-03T21:30:00'), undefined))
      .toBe(false)
  })
})

describe('the stored "checked in today" read', () => {
  it('treats ok and already as done, failures as pending', () => {
    expect(checkedInOn({ date: '2026-12-03', result: 'ok' }, '2026-12-03')).toBe(true)
    expect(checkedInOn({ date: '2026-12-03', result: 'already' }, '2026-12-03')).toBe(true)
    expect(checkedInOn({ date: '2026-12-03', result: 'failed' }, '2026-12-03')).toBe(false)
    expect(checkedInOn({ date: '2026-12-02', result: 'ok' }, '2026-12-03')).toBe(false)
    expect(checkedInOn(undefined, '2026-12-03')).toBe(false)
  })
})

interface FakeAccount {
  id: string
  lastCheckIn?: { date: string; result: 'ok' | 'already' | 'failed' }
}

interface Harness {
  store: AccountStore
  recorded: { id: string; date: string; result: string }[]
  asked: string[]
}

function fakeStore(accounts: readonly FakeAccount[]): Harness {
  const recorded: Harness['recorded'] = []
  const asked: string[] = []
  const store = {
    summaries: async () => accounts as unknown,
    credentialFor: async (id: string) => {
      asked.push(id)
      return { accessToken: `token-${id}` } as unknown as CodeBuddyCredential
    },
    recordCheckIn: async (id: string, date: string, result: string) => {
      recorded.push({ id, date, result })
    },
  } as unknown as AccountStore
  return { store, recorded, asked }
}

describe('a scheduler run', () => {
  it('dispatches both providers under one preference and records the provider day', async () => {
    const recorded: string[] = []
    const asked: string[] = []
    const store = {
      summaries: async () => [{ id: 'cb' }, { id: 'trae', provider: 'trae' }],
      credentialFor: async () => undefined,
      recordCheckIn: async (id: string, day: string) => { recorded.push(`${id}:${day}`) },
    } as unknown as AccountStore
    const result = await runAutoCheckIn({ accountStore: store,
      checkIn: async () => { throw new Error('must dispatch by account') },
      checkInAccount: async summary => { asked.push(summary.id); return { status: 'already', message: 'done' } },
      dateFor: summary => summary.provider === 'trae' ? '2026-12-16' : '2026-12-15',
    }, new Date('2026-12-15T10:00:00'))
    expect(asked).toEqual(['cb', 'trae'])
    expect(recorded).toEqual(['cb:2026-12-15', 'trae:2026-12-16'])
    expect(result.already).toBe(2)
  })
  it('checks in only the accounts that are not done today', async () => {
    const run = fakeStore([
      { id: 'a', lastCheckIn: { date: '2026-12-03', result: 'ok' } },
      { id: 'b' },
      { id: 'c', lastCheckIn: { date: '2026-12-02', result: 'failed' } },
    ])
    const attempts: string[] = []
    const result = await runAutoCheckIn({
      accountStore: run.store,
      checkIn: async credential => {
        attempts.push((credential as unknown as { accessToken: string }).accessToken)
        return { status: 'ok', message: 'ok' }
      },
    }, new Date('2026-12-03T10:00:00'))
    expect(attempts).toEqual(['token-b', 'token-c'])
    expect(result).toEqual({ attempted: 2, ok: 2, already: 0, failed: 0, skipped: 1 })
    expect(run.recorded).toEqual([
      { id: 'b', date: '2026-12-03', result: 'ok' },
      { id: 'c', date: '2026-12-03', result: 'ok' },
    ])
  })

  it('records an upstream "already" as checked in rather than a failure', async () => {
    const run = fakeStore([{ id: 'b' }])
    const result = await runAutoCheckIn({
      accountStore: run.store,
      checkIn: async () => ({ status: 'already', message: 'checked in today' }),
    }, new Date('2026-12-03T10:00:00'))
    expect(result).toEqual({ attempted: 1, ok: 0, already: 1, failed: 0, skipped: 0 })
    expect(run.recorded).toEqual([{ id: 'b', date: '2026-12-03', result: 'already' }])
  })

  it('keeps going after one account fails', async () => {
    const run = fakeStore([{ id: 'b' }, { id: 'c' }])
    const result = await runAutoCheckIn({
      accountStore: run.store,
      checkIn: async credential => {
        const token = (credential as unknown as { accessToken: string }).accessToken
        if (token === 'token-b') throw new Error('offline')
        return { status: 'ok', message: 'ok' }
      },
    }, new Date('2026-12-03T10:00:00'))
    expect(result).toEqual({ attempted: 2, ok: 1, already: 0, failed: 1, skipped: 0 })
    // A failed account is not recorded as done, so a manual retry still works.
    expect(run.recorded.map(entry => entry.id)).toEqual(['c'])
  })

  it('skips an account whose credential cannot be resolved', async () => {
    const store = {
      summaries: async () => [{ id: 'b' }],
      credentialFor: async () => undefined,
      recordCheckIn: async () => undefined,
    } as unknown as AccountStore
    const result = await runAutoCheckIn({ accountStore: store, checkIn: async () => ({ status: 'ok', message: 'ok' }) }, new Date('2026-12-03T10:00:00'))
    expect(result).toEqual({ attempted: 0, ok: 0, already: 0, failed: 0, skipped: 1 })
  })
})

describe('the local date key', () => {
  it('matches the stored check-in date format', () => {
    expect(localDateKey(new Date('2026-12-03T23:59:59'))).toBe('2026-12-03')
  })
})
