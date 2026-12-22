import { describe, expect, it } from 'vitest'
import { recordTraeCall, recordTraeQuota, viewTraeOperations } from '../src/trae-operations.ts'

// 2026-12-22 09:00 Beijing time (01:00 UTC).
const MORNING = Date.UTC(2026, 11, 22, 1)
// 2026-12-23 00:00 Beijing time (16:00 UTC on the 22nd).
const NEXT_DAY = Date.UTC(2026, 11, 22, 16)

describe('TRAE operation counter', () => {
  it('starts unknown: used 0 and no remaining until a quota is learned', () => {
    expect(viewTraeOperations(undefined, MORNING)).toEqual({ used: 0 })
  })

  it('counts accepted calls and resets when the Beijing day changes', () => {
    let state = recordTraeCall(undefined, MORNING)
    state = recordTraeCall(state, MORNING + 1000)
    expect(viewTraeOperations(state, MORNING + 2000)).toEqual({ used: 2 })
    expect(viewTraeOperations(state, NEXT_DAY)).toEqual({ used: 0 })
  })

  it('learns quota and remaining from a 4031 frame', () => {
    const state = recordTraeQuota(undefined, {
      quota: 58, used: 58, dimension: 'daily', resetsAtMs: NEXT_DAY,
    }, MORNING)
    expect(viewTraeOperations(state, MORNING)).toEqual({
      used: 58, quota: 58, remaining: 0, dimension: 'daily', resetsAtMs: NEXT_DAY,
    })
  })

  it('starts the next window from zero after the learned reset, keeping the quota', () => {
    const exhausted = recordTraeQuota(undefined, {
      quota: 58, used: 58, dimension: 'daily', resetsAtMs: NEXT_DAY,
    }, MORNING)
    expect(viewTraeOperations(exhausted, NEXT_DAY + 1)).toEqual({
      used: 0, quota: 58, remaining: 58, dimension: 'daily',
    })
  })

  it('never lowers the local count when a stale upstream used value arrives', () => {
    let state = recordTraeQuota(undefined, { quota: 58, used: 20, dimension: 'daily' }, MORNING)
    state = recordTraeCall(state, MORNING + 1)
    state = recordTraeCall(state, MORNING + 2)
    state = recordTraeQuota(state, { quota: 58, used: 10, dimension: 'daily' }, MORNING + 3)
    expect(viewTraeOperations(state, MORNING + 4)).toEqual({ used: 22, quota: 58, remaining: 36, dimension: 'daily' })
  })
})
