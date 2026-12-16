import { describe, expect, it, vi } from 'vitest'
import { createCatalogRefreshLoop } from '../src/catalog-refresh.ts'
import type { CodeBuddyModelInfo } from '../src/catalog.ts'

const MODELS: readonly CodeBuddyModelInfo[] = [
  { id: 'auto', name: 'Auto', contextWindow: 1, maxTokens: 1, supportsImages: false },
]

/** Manual timer harness: no wall-clock waiting, exact delay assertions. */
function harness(): {
  timers: { set: (callback: () => void, delayMs: number) => unknown; clear: (handle: unknown) => void }
  delays: () => number[]
  runNext: () => Promise<void>
} {
  let sequence = 0
  const pending = new Map<number, { callback: () => void; delayMs: number }>()
  return {
    timers: {
      set: (callback, delayMs) => {
        sequence += 1
        pending.set(sequence, { callback, delayMs })
        return sequence
      },
      clear: handle => { pending.delete(handle as number) },
    },
    delays: () => [...pending.values()].map(entry => entry.delayMs),
    runNext: async () => {
      const first = pending.entries().next()
      if (first.done === true) throw new Error('no pending timer')
      const [id, entry] = first.value
      pending.delete(id)
      entry.callback()
      // Let the async fetch/apply chain that the callback starts settle.
      await Promise.resolve()
      await Promise.resolve()
    },
  }
}

describe('createCatalogRefreshLoop', () => {
  it('applies a successful answer and schedules the TTL refresh', async () => {
    const clock = harness()
    const apply = vi.fn()
    const loop = createCatalogRefreshLoop({
      fetch: async () => MODELS,
      apply,
      now: () => 1_700_000_000_000,
      timers: clock.timers,
      refreshIntervalMs: 600_000,
    })
    await expect(loop.refresh()).resolves.toBe(true)
    expect(apply).toHaveBeenCalledWith(MODELS, 1_700_000_000_000)
    expect(clock.delays()).toEqual([600_000])
    loop.stop()
  })

  it('retries with capped exponential backoff after failures', async () => {
    const clock = harness()
    const onError = vi.fn()
    const fetch = vi.fn<() => Promise<readonly CodeBuddyModelInfo[]>>()
      .mockRejectedValueOnce(new Error('first'))
      .mockRejectedValueOnce(new Error('second'))
    const loop = createCatalogRefreshLoop({
      fetch,
      apply: vi.fn(),
      onError,
      timers: clock.timers,
      retryBaseMs: 30_000,
      retryMaxMs: 300_000,
    })

    await expect(loop.refresh()).resolves.toBe(false)
    expect(onError).toHaveBeenLastCalledWith(expect.any(Error), 1)
    expect(clock.delays()).toEqual([30_000])

    await clock.runNext()
    await vi.waitFor(() => { expect(fetch).toHaveBeenCalledTimes(2) })
    expect(onError).toHaveBeenLastCalledWith(expect.any(Error), 2)
    expect(clock.delays()).toEqual([60_000])
    loop.stop()
  })

  it('resets the backoff after a success', async () => {
    const clock = harness()
    const fetch = vi.fn<() => Promise<readonly CodeBuddyModelInfo[]>>()
      .mockRejectedValueOnce(new Error('down'))
      .mockResolvedValueOnce(MODELS)
    const loop = createCatalogRefreshLoop({
      fetch,
      apply: vi.fn(),
      timers: clock.timers,
      retryBaseMs: 30_000,
    })
    await loop.refresh()
    expect(clock.delays()).toEqual([30_000])
    await clock.runNext()
    await vi.waitFor(() => { expect(fetch).toHaveBeenCalledTimes(2) })
    expect(clock.delays()).toEqual([600_000])
    loop.stop()
  })

  it('treats a signed-out fetch as idle, not as a failure', async () => {
    const clock = harness()
    const onError = vi.fn()
    const loop = createCatalogRefreshLoop({
      fetch: async () => undefined,
      apply: vi.fn(),
      onError,
      timers: clock.timers,
      retryBaseMs: 30_000,
    })
    await expect(loop.refresh()).resolves.toBe(false)
    expect(onError).not.toHaveBeenCalled()
    expect(loop.lastError()).toBeUndefined()
    expect(clock.delays()).toEqual([30_000])
    loop.stop()
  })

  it('shares one in-flight attempt between concurrent callers', async () => {
    const clock = harness()
    let release: (() => void) | undefined
    const gate = new Promise<void>(resolve => { release = resolve })
    const fetch = vi.fn(async () => {
      await gate
      return MODELS
    })
    const loop = createCatalogRefreshLoop({
      fetch,
      apply: vi.fn(),
      timers: clock.timers,
    })
    const first = loop.refresh()
    const second = loop.refresh()
    expect(fetch).toHaveBeenCalledTimes(1)
    release?.()
    await expect(first).resolves.toBe(true)
    await expect(second).resolves.toBe(true)
    loop.stop()
  })

  it('drops a late answer after stop', async () => {
    const clock = harness()
    let release: (() => void) | undefined
    const gate = new Promise<void>(resolve => { release = resolve })
    const apply = vi.fn()
    const loop = createCatalogRefreshLoop({
      fetch: async () => { await gate; return MODELS },
      apply,
      timers: clock.timers,
    })
    const attempt = loop.refresh()
    loop.stop()
    release?.()
    await expect(attempt).resolves.toBe(false)
    expect(apply).not.toHaveBeenCalled()
    expect(clock.delays()).toEqual([])
  })
})
