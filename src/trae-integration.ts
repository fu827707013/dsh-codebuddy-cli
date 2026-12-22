import type { Context } from '@deepseek-ai/cordis'
import type { SettingsNamespace } from '@deepseek-ai/dsh-settings'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { writeFileAtomic } from '@deepseek-ai/dsh-atomic-write'
import { resolveDshHome } from '@deepseek-ai/dsh-home-paths'
import { TraeCredentialStore, type TraeCredential } from '../vendor/trae/src/auth.ts'
import { resolveTraeIdentity } from '../vendor/trae/src/identity.ts'
import { traeStorageCandidates } from '../vendor/trae/src/paths.ts'
import { refreshTraeCredential } from '../vendor/trae/src/refresh.ts'
import { TraeUsageClient, type TraeUsageSnapshot } from '../vendor/trae/src/usage.ts'
import { TraeSoloUpstreamClient } from '../vendor/trae/src/solo.ts'
import { TraeSoloRemoteCatalogClient } from '../vendor/trae/src/solo-remote.ts'
import { TraeCatalog, mergeTraeModelSources, deriveCatalog, type TraeModelInfo } from '../vendor/trae/src/catalog.ts'
import { createTraeShim } from '../vendor/trae/src/shim.ts'
import { createTraeAdapter } from '../vendor/trae/src/adapter.ts'
import type { AccountStore, AccountSummary, StoredAccount } from './account-store.ts'
import type { CodeBuddyWebAccount, CodeBuddyWebCredits, CodeBuddyWebStatus, CodeBuddyWebModelSelection, CodeBuddyCheckInOutcome, CodeBuddyCreditStats, CodeBuddyTraeOperations } from './status-paths.ts'
import { createDailyCheckin, beijingDay, accountKey, type DailyState } from './trae-checkin.ts'
import { AccountModelAdapter } from './account-adapter.ts'
import type { TraeQuotaSnapshot } from '../vendor/trae/src/trae-sse.ts'
import { recordTraeCall, recordTraeQuota, viewTraeOperations, type TraeOperationState } from './trae-operations.ts'

async function readJson<T>(path: string): Promise<T | undefined> {
  try { return JSON.parse(await readFile(path, 'utf8')) as T }
  catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return undefined
    throw new Error('TRAE local state is unreadable')
  }
}
/** Legacy preferences written by the previous standalone TRAE plugin. */
interface LegacyTraePreferences {
  enabled?: boolean
  enabledModels?: string[] | null
}

const outcomeMessages: Record<string, string> = {
  claimed: '今天已领取签到积分', already: '今天已签到',
  'device-already': '此设备今天已参与签到', disabled: '服务器未开放签到',
  failed: '签到失败，请稍后重试',
}
export function traeCredits(snapshot: TraeUsageSnapshot, now = Date.now()): CodeBuddyWebCredits {
  const accounts = snapshot.packs.map(pack => {
    const total = pack.creditsLimit ?? 0
    const used = pack.consumedCredits ?? 0
    const expired = pack.endTimeMs > 0 && pack.endTimeMs <= now
    return { packageCode: pack.entitlementId, packageName: pack.displayDesc, total, size: total,
      used, remain: Math.max(0, total - used), expired,
      expiringSoon: !expired && pack.endTimeMs > 0 && pack.endTimeMs - now <= 7 * 86400_000,
      ...(pack.endTimeMs > 0 ? { expireAtMs: pack.endTimeMs } : {}) }
  })
  return { total: Math.max(0, snapshot.summary.totalAmount - snapshot.summary.consumedAmount), accounts }
}

export interface TraeAccountIntegration {
  ready: Promise<void>
  active(): boolean
  accountChanged(): Promise<void>
  login(): Promise<CodeBuddyWebAccount>
  webAccount(summary: AccountSummary): Promise<CodeBuddyWebAccount>
  status(accountId?: string): Promise<CodeBuddyWebStatus>
  selection(): Promise<CodeBuddyWebModelSelection>
  setModels(ids: readonly string[]): Promise<CodeBuddyWebModelSelection>
  checkIn(id: string): Promise<CodeBuddyCheckInOutcome>
  stats(): Promise<CodeBuddyCreditStats>
}

/** One account store and one scheduler; protocol clients remain provider-specific. */
export function applyTraeIntegration(ctx: Context, accounts: AccountStore): TraeAccountIntegration {
  const home = resolveDshHome()
  const shutdown = new AbortController()
  const signal = () => AbortSignal.any([shutdown.signal, AbortSignal.timeout(30_000)])
  const identity = () => resolveTraeIdentity(traeStorageCandidates(), 'cn')
  const localStore = new TraeCredentialStore({ region: 'cn', edition: 'cn',
    ownPath: join(home, 'codebuddy-trae.auth.json'),
    refresh: async credential => refreshTraeCredential(credential, undefined, await identity()) })
  let selected: StoredAccount | undefined
  const catalogs = new Map<string, { at: number; rows: TraeModelInfo[] }>()
  const refreshing = new Map<string, Promise<void>>()
  const balances = new Map<string, { at: number; credits: CodeBuddyWebCredits }>()
  const refreshTokens = new Map<string, Promise<TraeCredential>>()
  const operations = new Map<string, TraeOperationState>()
  const operationWrites = new Map<string, Promise<void>>()
  const operationPath = (key: string) => join(home, `codebuddy-trae.ops.${key}.json`)
  const readOperations = async (key: string): Promise<TraeOperationState | undefined> => {
    const saved = operations.get(key)
    if (saved !== undefined) return saved
    const stored = await readJson<TraeOperationState>(operationPath(key)).catch(() => undefined)
    if (stored !== undefined) operations.set(key, stored)
    return stored
  }
  const updateOperations = (key: string,
    change: (state: TraeOperationState | undefined, now: number) => TraeOperationState): void => {
    const previous = operationWrites.get(key) ?? Promise.resolve()
    const next = previous.then(async () => {
      const state = await readOperations(key)
      const updated = change(state, Date.now())
      operations.set(key, updated)
      await writeFileAtomic(operationPath(key), JSON.stringify(updated, null, 2), { mode: 0o600 })
    }).catch(() => { /* Counting is best effort; a failed write must not fail the chat turn. */ })
    operationWrites.set(key, next)
  }
  const operationsFor = async (id: string): Promise<CodeBuddyTraeOperations> => {
    const owner = (await accounts.read()).accounts[id]
    const uid = owner?.trae?.userId ?? owner?.uid
    if (uid === undefined) return { used: 0 }
    const key = accountKey(uid)
    await (operationWrites.get(key) ?? Promise.resolve())
    return viewTraeOperations(await readOperations(key), Date.now())
  }
  const chatHooks = {
    onCall: (credential: TraeCredential) => {
      updateOperations(accountKey(credential.userId), (state, now) => recordTraeCall(state, now))
    },
    onQuota: (credential: TraeCredential, snapshot: TraeQuotaSnapshot) => {
      updateOperations(accountKey(credential.userId), (state, now) => recordTraeQuota(state, snapshot, now))
    },
  }
  let invalidate: (() => void) | undefined
  const current = async (id: string): Promise<TraeCredential> => {
    const value = (await accounts.read()).accounts[id]
    if (value?.provider !== 'trae' || !value.trae) throw new Error('TRAE account not found')
    const token = value.trae
    if (token.expiresAtMs > Date.now() + 60_000) return token
    let pending = refreshTokens.get(id)
    if (!pending) {
      pending = (async () => {
        const refreshed = { ...token, ...await refreshTraeCredential(token, undefined, await identity()), source: 'dsh' as const }
        await accounts.updateTrae(id, refreshed)
        return refreshed
      })().finally(() => { refreshTokens.delete(id) })
      refreshTokens.set(id, pending)
    }
    return pending
  }
  const usageFor = (id: string) => new TraeUsageClient({
    credential: () => current(id), deviceId: async () => (await identity()).deviceId })
  const refresh = async (id: string, force = false) => {
    if (!force && Date.now() - (catalogs.get(id)?.at ?? 0) < 300_000) return
    let pending = refreshing.get(id)
    if (!pending) {
      pending = (async () => {
        const credential = () => current(id)
        const client = new TraeSoloUpstreamClient({ credential, identity })
        const remote = new TraeSoloRemoteCatalogClient({ credential })
        const [wire, discovered] = await Promise.all([client.fetchModels(signal()), remote.fetchModels(signal())])
        const rows = deriveCatalog(mergeTraeModelSources(discovered, wire), new Set())
        // Removed accounts cannot reappear through an outstanding fetch.
        if ((await accounts.read()).accounts[id]?.provider === 'trae') catalogs.set(id, { at: Date.now(), rows })
        invalidate?.()
      })().finally(() => { refreshing.delete(id) })
      refreshing.set(id, pending)
    }
    await pending
  }
  const balance = async (id: string): Promise<CodeBuddyWebCredits> => {
    const saved = balances.get(id)
    if (saved && Date.now() - saved.at < 30_000) return saved.credits
    const credits = traeCredits(await usageFor(id).snapshot(signal()))
    balances.set(id, { at: Date.now(), credits })
    return credits
  }
  const daily = new Map<string, ReturnType<typeof createDailyCheckin>>()
  const checkIn = async (id: string): Promise<CodeBuddyCheckInOutcome> => {
    const token = await current(id)
    let runner = daily.get(id)
    if (!runner) {
      const path = join(home, `codebuddy-trae.checkin.${accountKey(token.userId)}.json`)
      runner = createDailyCheckin({
        account: async () => (await current(id)).userId,
        read: async () => await readJson<DailyState>(path) ?? await readJson<DailyState>(join(home, 'codebuddy-trae.checkin.json')),
        write: state => writeFileAtomic(path, JSON.stringify(state, null, 2), { mode: 0o600 }),
        status: () => usageFor(id).checkinStatus(signal()),
        claim: () => usageFor(id).claimCheckin(signal()),
      })
      daily.set(id, runner)
    }
    const state = await runner.run()
    const outcome = state?.outcome ?? 'failed'
    const status = outcome === 'claimed' ? 'ok' : ['already', 'device-already'].includes(outcome) ? 'already' : 'failed'
    await accounts.recordCheckIn(id, beijingDay(Date.now()), status)
    balances.delete(id)
    return { status, message: outcomeMessages[outcome] ?? outcomeMessages.failed! }
  }
  const webAccount = async (summary: AccountSummary): Promise<CodeBuddyWebAccount> => {
    let state = await readJson<DailyState>(join(home, `codebuddy-trae.checkin.${accountKey(summary.uid)}.json`))
      ?? await readJson<DailyState>(join(home, 'codebuddy-trae.checkin.json'))
    if (state?.day !== beijingDay(Date.now()) || state.account !== accountKey(summary.uid)) state = undefined
    const result: CodeBuddyWebAccount = { ...summary, provider: 'trae',
      ...(state?.outcome === 'device-already' ? { checkInMessage: '设备今天已参与' } : {}),
      checkedInToday: summary.lastCheckIn?.date === beijingDay(Date.now())
        && summary.lastCheckIn.result !== 'failed'
        || !!state && ['claimed', 'already', 'device-already'].includes(state.outcome) }
    try { return { ...result, credits: await balance(summary.id), creditUpdatedAtMs: Date.now() } }
    catch { return { ...result, creditError: 'TRAE 积分读取失败，请重新登录或稍后刷新' } }
  }
  const syncSelected = async () => {
    const document = await accounts.read()
    selected = document.activeId ? document.accounts[document.activeId] : undefined
    invalidate?.()
  }
  const importLocal = async (activate = true): Promise<CodeBuddyWebAccount> => {
    const token = await localStore.current()
    if (!token) throw new Error('请先在本机 TRAE 国内版登录，然后再次点击添加账号')
    // Verify a read against this identity before accepting it into the common store.
    const probe = new TraeUsageClient({ credential: async () => token, deviceId: async () => (await identity()).deviceId })
    const credits = traeCredits(await probe.snapshot(signal()))
    const id = `trae-${accountKey(token.userId)}`
    const before = await accounts.read()
    const existing = before.accounts[id]
    const legacy = existing ? undefined : await readJson<LegacyTraePreferences>(join(home, 'codebuddy-trae.preferences.json'))
    await accounts.add({ ...existing, id, provider: 'trae', trae: { ...token, source: 'dsh' },
      uid: token.userId, ...(token.accountName ? { nickname: token.accountName } : {}),
      domain: 'cn', accessToken: token.accessToken, refreshToken: token.refreshToken ?? '',
      expiresAtMs: token.expiresAtMs,
      ...(!existing && legacy ? { enabledModels: legacy.enabled ? legacy.enabledModels : [] } : {}) })
    const priorCheckIn = await readJson<DailyState>(join(home, 'codebuddy-trae.checkin.json'))
    if (!existing?.lastCheckIn && priorCheckIn?.account === accountKey(token.userId)
      && priorCheckIn.day === beijingDay(Date.now())
      && ['claimed', 'already', 'device-already'].includes(priorCheckIn.outcome)) {
      await accounts.recordCheckIn(id, priorCheckIn.day, priorCheckIn.outcome === 'claimed' ? 'ok' : 'already')
    }
    if (activate) await accounts.setActive(id)
    else if (!before.activeId) await accounts.clearActive()
    balances.set(id, { at: Date.now(), credits })
    await syncSelected()
    void refresh(id).catch(() => {})
    return webAccount((await accounts.summaries()).find(s => s.id === id)!)
  }
  const selection = async (): Promise<CodeBuddyWebModelSelection> => {
    await syncSelected()
    if (selected?.provider !== 'trae') throw new Error('请先在账号管理切换到 TRAE 账号')
    const id = selected.id
    await refresh(id)
    const latest = (await accounts.read()).accounts[id]
    const enabled = latest?.enabledModels ?? null
    return { choices: (catalogs.get(id)?.rows ?? []).map(m => ({ id: m.id, name: m.name,
      enabled: enabled === null || enabled.includes(m.id) })), restricted: enabled !== null, writable: true }
  }
  const catalog = new TraeCatalog('cn')
  catalog.current = () => {
    if (selected?.provider !== 'trae') return []
    const rows = catalogs.get(selected.id)?.rows ?? []
    return selected.enabledModels == null ? rows : rows.filter(m => selected!.enabledModels!.includes(m.id))
  }
  const credential = async () => {
    const document = await accounts.read()
    const id = document.activeId
    if (!id || document.accounts[id]?.provider !== 'trae') throw new Error('请先切换到 TRAE 账号')
    return current(id)
  }
  const shim = createTraeShim({ catalog, client: new TraeSoloUpstreamClient({ credential, identity, ...chatHooks }) })
  const accountShims = new Set<ReturnType<typeof createTraeShim>>()
  const accountAdapters = new Map<string, ReturnType<typeof createTraeAdapter>>()
  const pendingAdapters = new Map<string, Promise<ReturnType<typeof createTraeAdapter>>>()
  const adapterFor = async (id: string) => {
    if (shutdown.signal.aborted) throw new Error('Plugin stopped')
    let pending = pendingAdapters.get(id)
    if (!pending) {
      pending = (async () => {
        const ownCatalog = new TraeCatalog('cn')
        ownCatalog.current = () => catalogs.get(id)?.rows ?? []
        const ownShim = createTraeShim({ catalog: ownCatalog,
          client: new TraeSoloUpstreamClient({ credential: () => current(id), identity, ...chatHooks }) })
        accountShims.add(ownShim)
        await ownShim.ready
        if (shutdown.signal.aborted) throw new Error('Plugin stopped')
        const own = createTraeAdapter({ shim: ownShim, catalog: ownCatalog, displayName: 'TRAE',
          resolveAttachments: () => ctx.get('attachments') })
        accountAdapters.set(id, own)
        return own
      })()
      pendingAdapters.set(id, pending)
      pending.catch(() => { pendingAdapters.delete(id) })
    }
    const own = await pending
    await refresh(id)
    return own.adapter
  }
  ctx.effect(() => () => {
    shutdown.abort(); void shim.close()
    for (const ownShim of accountShims) void ownShim.close()
  })
  const ready = shim.ready.then(async () => {
    if (shutdown.signal.aborted) return
    const adapter = createTraeAdapter({ shim, catalog, displayName: 'TRAE',
      resolveAttachments: () => ctx.get('attachments') })
    invalidate = () => {
      adapter.invalidate()
      for (const own of accountAdapters.values()) own.invalidate()
      ctx.emit('llm/models-updated', 'trae')
    }
    const release = ctx.llm.registerAdapter(['trae'], new AccountModelAdapter({
      provider: 'trae', accounts, adapterFor, fallback: adapter.adapter,
    }))
    const directory = ctx.llm.registerConfigurableProviders([{ provider: 'trae', displayName: 'TRAE',
      settingsNs: 'llm-codebuddy-cli' as SettingsNamespace, settingsPath: [], declared: false }])
    ctx.effect(() => () => { release(); directory() })
    // Migrate the previously connected login once; do not switch the current account.
    if (!(await accounts.summaries()).some(s => s.provider === 'trae')
      && await readJson<unknown>(join(home, 'codebuddy-trae.auth.json'))) {
      await importLocal(false).catch(() => {})
    }
    await syncSelected()
    if (selected?.provider === 'trae') await refresh(selected.id)
  }).catch(() => { ctx.logger.warn('TRAE initialization failed; reselect or sign in again') })
  return {
    ready,
    active: () => selected?.provider === 'trae',
    accountChanged: async () => { await ready; await syncSelected(); if (selected?.provider === 'trae') await refresh(selected.id).catch(() => {}) },
    login: async () => {
      try { return await importLocal() }
      catch { throw new Error('TRAE 账号添加失败，请先在本机 TRAE 国内版登录后重试') }
    }, webAccount, selection, checkIn,
    setModels: async ids => {
      const before = (await accounts.read()).activeId
      const value = await selection()
      if (ids.some(id => !value.choices.some(m => m.id === id))) throw new Error('unknown model')
      const id = (await accounts.read()).activeId
      if (!id || id !== before) throw new Error('账号已切换，请刷新模型页后重试')
      await accounts.setModels(id, [...ids])
      await syncSelected()
      return selection()
    },
    status: async accountId => {
      const document = await accounts.read()
      const id = accountId ?? document.activeId
      const owner = id ? document.accounts[id] : undefined
      if (!id || owner?.provider !== 'trae') return { status: 'signed-out' }
      const base = { status: 'signed-in' as const, nickname: owner.nickname ?? owner.uid,
        domain: 'TRAE CN', source: 'dsh' as const, expiresAt: owner.expiresAtMs }
      let models: CodeBuddyWebModelSelection | undefined
      try {
        await refresh(id)
        const enabled = (await accounts.read()).accounts[id]?.enabledModels ?? null
        models = { choices: (catalogs.get(id)?.rows ?? []).map(m => ({ id: m.id, name: m.name,
          enabled: enabled === null || enabled.includes(m.id) })), restricted: enabled !== null, writable: true }
      } catch { /* Balance remains independent of catalog availability. */ }
      const names = Object.fromEntries((catalogs.get(id)?.rows ?? []).map(m => [m.id, m.name]))
      const catalog = { rates: {}, names }
      const operations = await operationsFor(id)
      try { return { ...base, operations, catalog, ...(models ? { selection: models } : { modelsUnavailable: true }), credits: await balance(id) } }
      catch { return { ...base, operations, catalog, ...(models ? { selection: models } : { modelsUnavailable: true }),
        creditsError: 'TRAE 积分读取失败，请重新登录或稍后刷新' } }
    },
    stats: async () => {
      await syncSelected()
      if (selected?.provider !== 'trae') throw new Error('TRAE account not active')
      const id = selected.id
      balances.delete(id)
      await balance(id)
      const day = beijingDay(Date.now())
      return { status: 'partial', rangeStart: day, rangeEnd: day, collectedAt: Date.now(),
        usageUnavailable: true, message: 'TRAE 接口提供积分包余额，未提供按日、模型及请求明细；这些统计显示为 —。',
        summary: { usageToday: null, usage7Days: null, usageThisMonth: null },
        daily: [], models: [], requests: [], accounts: [{ accountId: selected.id,
          accountName: selected.nickname ?? selected.uid, ok: true, usageToday: null, usage7Days: null, usageThisMonth: null }],
        detailLimit: 0 }
    },
  }
}
