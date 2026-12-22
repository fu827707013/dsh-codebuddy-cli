/**
 * Account card (workbuddy-switch style) and the OAuth sign-in entry point.
 *
 * Each stored CodeBuddy account renders as one card: an avatar block, the
 * display name with a masked identity, status chips (checked-in, token
 * expired, suggested priority), the aggregated credit total with the number
 * of packages and a refresh time, the soon-to-expire resource bars with
 * expiry dates and progress, and a footer with "set as current" (or the
 * active pill). The card also opens an "all packages" dialog and a small
 * action menu (refresh token / manual check-in / delete).
 *
 * The account grid header carries the "OAuth sign in to add account" button,
 * which starts the polling login and opens the auth URL in a new tab.
 *
 * @module dsh-codebuddy-cli/client/account-card
 */

import { useEffect, useRef, useState } from 'react'
import type { CSSProperties } from 'react'
import {
  CODEBUDDY_CHECKIN_PATH,
  CODEBUDDY_DELETE_ACCOUNT_PATH,
  CODEBUDDY_IMPORT_ACCOUNT_PATH,
  CODEBUDDY_LOGIN_POLL_PATH,
  CODEBUDDY_LOGIN_START_PATH,
  CODEBUDDY_SWITCH_ACCOUNT_PATH,
} from '../status-paths.ts'
import type {
  CodeBuddyCheckInOutcome,
  CodeBuddyImportAccountResult,
  CodeBuddyLoginPollResult,
  CodeBuddyLoginStartResult,
  CodeBuddyWebAccount,
  CodeBuddyWebCredits,
} from '../status-paths.ts'
import type { CodeBuddySettingsKey } from './locales.ts'
import css from './CodeBuddyPluginCard.module.css'
import { UserGlyph } from './ui.tsx'

/** Localized copy injected by the browser-plugin registration. */
export interface AccountCardInjected {
  t: (key: CodeBuddySettingsKey, params?: Record<string, unknown>) => string
}

function cx(...names: Array<string | undefined>): string {
  return names.filter(name => name !== undefined && name !== '').join(' ')
}

/** Format a number with thousands separators. */
function formatNumber(value: number): string {
  return new Intl.NumberFormat(undefined).format(value)
}

/** Format an epoch-ms date as `MM/DD 到期` or `长期有效`. */
function formatExpiry(expireAtMs: number | undefined): string {
  if (expireAtMs === undefined) return ''
  const date = new Date(expireAtMs)
  if (Number.isNaN(date.getTime())) return ''
  const mm = String(date.getMonth() + 1).padStart(2, '0')
  const dd = String(date.getDate()).padStart(2, '0')
  return `${mm}/${dd}`
}

/** Format a full date for the packages dialog. */
function formatFullDate(expireAtMs: number | undefined): string {
  if (expireAtMs === undefined) return ''
  const date = new Date(expireAtMs)
  if (Number.isNaN(date.getTime())) return ''
  return `${date.getFullYear()}/${String(date.getMonth() + 1).padStart(2, '0')}/${String(date.getDate()).padStart(2, '0')}`
}

/** Resource packages with remaining > 0, sorted by expiry (earliest first). */
function usableResources(credits: CodeBuddyWebCredits | undefined) {
  if (credits === undefined) return []
  return credits.accounts
    .filter(account => account.remain > 0)
    .map((account, index) => ({ account, index }))
    .sort((left, right) => {
      const le = left.account.expireAtMs ?? Number.POSITIVE_INFINITY
      const re = right.account.expireAtMs ?? Number.POSITIVE_INFINITY
      return le === re ? left.index - right.index : le - re
    })
    .map(entry => entry.account)
}

/** One resource bar row: remaining chip, name, expiry, progress. */
function ResourceBar({ resource, t }: {
  resource: { packageName: string; remain: number; total: number; size: number; expireAtMs?: number; expired: boolean; expiringSoon: boolean }
  t: AccountCardInjected['t']
}): React.ReactNode {
  const percent = resource.total > 0 ? Math.max(0, Math.min(100, (resource.remain / resource.total) * 100)) : 0
  const expiryClass = resource.expired
    ? css.accountCardResourceExpiryExpired
    : resource.expiringSoon
      ? css.accountCardResourceExpirySoon
      : undefined
  const expiryText = resource.expired
    ? t('accountCardExpired')
    : resource.expiringSoon
      ? t('accountCardExpiresIn7d')
      : resource.expireAtMs !== undefined
        ? t('accountCardExpiresAt', { date: formatExpiry(resource.expireAtMs) })
        : t('accountCardLongLived')
  return (
    <div className={css.accountCardResource}>
      <div className={css.accountCardResourceRow}>
        <span className={css.accountCardResourceRemain}>{formatNumber(resource.remain)}</span>
        <span className={css.accountCardResourceName} title={resource.packageName}>{resource.packageName}</span>
        <span className={cx(css.accountCardResourceExpiry, expiryClass)}>{expiryText}</span>
      </div>
      <div className={css.progressTrack} style={{ marginTop: 4 }} role="progressbar" aria-label={resource.packageName}
        aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}>
        <div className={css.progressFill} style={{ width: `${percent}%`, ...(resource.expiringSoon || resource.expired ? { background: 'var(--dsw-alias-state-warn-primary, #d97706)' } : {}) }} />
      </div>
    </div>
  )
}

/** Small status chip (badge), styled by the shared token chips. */
function Chip({ tone, children }: { tone: 'neutral' | 'success' | 'warning' | 'danger'; children: React.ReactNode }): React.ReactNode {
  const toneClass = tone === 'success'
    ? undefined
    : tone === 'warning'
      ? css.chipWarning
      : tone === 'danger'
        ? css.chipError
        : css.chipNeutral
  return <span className={cx(css.badge, toneClass)}>{children}</span>
}

/** Account card component. */
function AccountCard({ account, onChanged, t }: {
  account: CodeBuddyWebAccount
  onChanged: () => void
  t: AccountCardInjected['t']
}): React.ReactNode {
  const [resourcesOpen, setResourcesOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const [menuError, setMenuError] = useState<string | undefined>(undefined)
  const [checkInNote, setCheckInNote] = useState<CodeBuddyCheckInOutcome | undefined>(undefined)
  const mounted = useRef(true)
  const menuRef = useRef<HTMLDivElement | null>(null)
  const name = account.nickname ?? account.uid ?? t('accountCardUnnamed')
  const expired = account.expiresAtMs > 0 && account.expiresAtMs < Date.now()
  const resources = usableResources(account.credits)
  const visible = resources.slice(0, 2)
  const all = resources

  useEffect(() => {
    mounted.current = true
    return () => { mounted.current = false }
  }, [])

  // A menu inside a card closes on an outside press or Escape, like the host's
  // own menus; without this the only way out was clicking the trigger again.
  useEffect(() => {
    if (!menuOpen) return
    const onPointer = (event: PointerEvent): void => {
      if (menuRef.current !== null && !menuRef.current.contains(event.target as Node)) setMenuOpen(false)
    }
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') setMenuOpen(false)
    }
    document.addEventListener('pointerdown', onPointer, true)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onPointer, true)
      document.removeEventListener('keydown', onKey)
    }
  }, [menuOpen])

  // The packages dialog dismisses on Escape as well as the backdrop.
  useEffect(() => {
    if (!resourcesOpen) return
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') setResourcesOpen(false)
    }
    document.addEventListener('keydown', onKey)
    return () => { document.removeEventListener('keydown', onKey) }
  }, [resourcesOpen])

  const run = async (path: string, body: unknown): Promise<void> => {
    setBusy(true)
    setMenuError(undefined)
    try {
      const response = await fetch(path, {
        method: 'POST',
        headers: { 'content-type': 'application/json', accept: 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify(body),
      })
      if (!response.ok) {
        const detail: unknown = await response.json().catch(() => undefined)
        const message = typeof (detail as { error?: unknown } | undefined)?.error === 'string'
          ? (detail as { error: string }).error
          : `HTTP ${String(response.status)}`
        throw new Error(message)
      }
      onChanged()
    } catch (cause: unknown) {
      if (mounted.current) setMenuError(cause instanceof Error ? cause.message : t('requestFailed'))
    } finally {
      if (mounted.current) setBusy(false)
    }
  }

  const runCheckIn = async (): Promise<void> => {
    setBusy(true)
    setMenuError(undefined)
    setCheckInNote(undefined)
    try {
      const response = await fetch(CODEBUDDY_CHECKIN_PATH, {
        method: 'POST',
        headers: { 'content-type': 'application/json', accept: 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ id: account.id }),
      })
      const body: unknown = await response.json().catch(() => undefined)
      if (!response.ok) {
        const detail = typeof (body as { error?: unknown } | undefined)?.error === 'string'
          ? (body as { error: string }).error
          : `HTTP ${String(response.status)}`
        throw new Error(detail)
      }
      if (mounted.current) setCheckInNote(body as CodeBuddyCheckInOutcome)
      onChanged()
    } catch (cause: unknown) {
      if (mounted.current) setMenuError(cause instanceof Error ? cause.message : t('requestFailed'))
    } finally {
      if (mounted.current) setBusy(false)
    }
  }

  const checkInFeedback = (): React.ReactNode => {
    if (checkInNote === undefined) return null
    if (checkInNote.status === 'ok' || checkInNote.status === 'already') {
      return <span className={css.accountCardCheckInOk}>{t(checkInNote.status === 'ok' ? 'checkInSuccess' : 'checkInAlready')}</span>
    }
    return <span className={css.accountCardCheckInFail}>{t('checkInFailed', { message: checkInNote.message })}</span>
  }

  return (
    <article className={css.accountCard}>
      <header className={cx(css.accountCardHeader, account.active ? css.accountCardActiveHeader : undefined)}>
        <div className={css.accountAvatar} aria-hidden="true">{name.charAt(0).toUpperCase()}</div>
        <div style={{ minWidth: 0, flex: 1 }}>
          <h3 className={css.accountCardName} title={name}>{name}</h3>
          <div className={css.accountCardChips}>
            <Chip tone="neutral">{account.provider === 'trae' ? 'TRAE' : 'CodeBuddy'}</Chip>
            {account.checkedInToday === true ? (
              <Chip tone="success">{account.checkInMessage ?? t('accountCardCheckedIn')}</Chip>
            ) : account.checkedInToday === false ? (
              <Chip tone="neutral">{t('accountCardNotCheckedIn')}</Chip>
            ) : null}
            {expired ? <Chip tone="danger">{t('accountCardTokenExpired')}</Chip> : null}
          </div>
        </div>
        <div ref={menuRef} style={{ position: 'relative', flex: 'none' }}>
          <button
            type="button"
            className={css.iconButton}
            aria-label={t('accountCardMore')}
            title={t('accountCardMore')}
            onClick={() => { setMenuOpen(!menuOpen) }}
          >
            ⋯
          </button>
          {menuOpen ? (
            <div className={css.menu}>
              <button type="button" className={css.menuItem} disabled={busy} onClick={() => { setMenuOpen(false); void run(CODEBUDDY_SWITCH_ACCOUNT_PATH, { id: account.id }) }}>
                {t('accountCardSetActive')}
              </button>
              {account.checkedInToday !== true ? (
                <button type="button" className={css.menuItem} disabled={busy} onClick={() => { setMenuOpen(false); void runCheckIn() }}>
                  {t('accountCardCheckIn')}
                </button>
              ) : null}
              <button
                type="button"
                className={cx(css.menuItem, css.menuItemDanger)}
                disabled={busy}
                onClick={() => {
                  setMenuOpen(false)
                  if (window.confirm(t('accountConfirmDelete'))) {
                    void run(CODEBUDDY_DELETE_ACCOUNT_PATH, { id: account.id })
                  }
                }}
              >
                {t('accountCardDelete')}
              </button>
              {menuError !== undefined ? <div className={css.menuError}>{menuError}</div> : null}
            </div>
          ) : null}
        </div>
      </header>

      <section className={css.accountCardBody}>
        {account.creditError !== undefined ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, color: 'var(--dsw-alias-state-error-primary)' }}>
            {t('accountCardCreditError')}: {account.creditError}
          </div>
        ) : account.credits === undefined ? (
          <div style={{ fontSize: 13, color: 'var(--dsw-alias-label-secondary)' }}>{t('accountCardCreditWaiting')}</div>
        ) : (
          <>
            <div className={css.accountCardCreditRow}>
              <span className={css.accountCardCreditTotal}>{formatNumber(account.credits.total)}</span>
              <span className={css.accountCardCreditMeta}>
                {t('accountCardPackageCount', { count: String(account.credits.accounts.length) })}
              </span>
              {account.creditUpdatedAtMs !== undefined ? (
                <span className={css.accountCardCreditUpdated}>
                  {t('accountCardUpdatedAt', { time: formatTime(account.creditUpdatedAtMs) })}
                </span>
              ) : null}
            </div>
            <div>
              <div className={css.accountCardSectionLabel}>{t('accountCardExpiringSoon')}</div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 6 }}>
                {visible.length > 0 ? visible.map((resource, index) => (
                  <ResourceBar
                    key={`${resource.packageName}-${String(index)}`}
                    resource={resource}
                    t={t}
                  />
                )) : <div style={{ fontSize: 12, color: 'var(--dsw-alias-label-tertiary)' }}>{t('accountCardNoCredit')}</div>}
              </div>
            </div>
            {all.length > 2 ? (
              <button type="button" className={css.accountCardViewAll} onClick={() => { setResourcesOpen(true) }}>
                {t('accountCardViewAll')} →
              </button>
            ) : null}
          </>
        )}
      </section>

      <footer className={css.accountCardFooter}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0, flex: 1 }}>
          {checkInFeedback()}
          {account.checkedInToday !== true ? (
            <button
              type="button"
              className={cx(css.button, css.buttonCompact)}
              disabled={busy}
              onClick={() => { void runCheckIn() }}
            >
              {busy ? t('checkingIn') : t('accountCardCheckIn')}
            </button>
          ) : null}
        </div>
        {account.active ? (
          <span className={css.accountCardActivePill}>{t('accountCardActive')}</span>
        ) : (
          <button
            type="button"
            className={cx(css.button, css.buttonCompact)}
            disabled={busy}
            onClick={() => { void run(CODEBUDDY_SWITCH_ACCOUNT_PATH, { id: account.id }) }}
          >
            {t('accountCardSetActive')}
          </button>
        )}
      </footer>

      {resourcesOpen ? (
        <div style={dialogBackdropStyle} onClick={() => { setResourcesOpen(false) }}>
          <div
            style={dialogStyle}
            role="dialog"
            aria-modal="true"
            aria-label={t('accountCardAllPackages')}
            onClick={event => event.stopPropagation()}
          >
            <h3 style={{ margin: '0 0 4px', fontSize: 14, fontWeight: 600, color: 'var(--dsw-alias-label-primary)' }}>
              {t('accountCardAllPackages')}
            </h3>
            <p style={{ margin: '0 0 12px', fontSize: 12, color: 'var(--dsw-alias-label-secondary)' }}>
              {t('accountCardPackagesOf', { name, count: String(all.length) })}
            </p>
            {all.length === 0 ? (
              <div style={{ padding: '12px 0', textAlign: 'center', fontSize: 13, color: 'var(--dsw-alias-label-secondary)' }}>
                {t('accountCardNoCredit')}
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10, maxHeight: '60vh', overflowY: 'auto' }}>
                {all.map((resource, index) => {
                  const percent = resource.total > 0 ? Math.max(0, Math.min(100, (resource.remain / resource.total) * 100)) : 0
                  const expiryText = resource.expired
                    ? t('accountCardExpired')
                    : resource.expiringSoon
                      ? t('accountCardExpiresIn7d')
                      : resource.expireAtMs !== undefined
                        ? t('accountCardExpiresAt', { date: formatFullDate(resource.expireAtMs) })
                        : t('accountCardLongLived')
                  return (
                    <div key={`${resource.packageName}-${String(index)}`}>
                      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 }}>
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontSize: 13, fontWeight: 500, color: 'var(--dsw-alias-label-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{resource.packageName}</div>
                          <div style={{ fontSize: 11, color: 'var(--dsw-alias-label-secondary)', marginTop: 2 }}>{expiryText}</div>
                        </div>
                        <div style={{ flex: 'none', textAlign: 'right', fontSize: 12 }}>
                          <div style={{ fontWeight: 500, color: 'var(--dsw-alias-label-primary)' }}>{formatNumber(resource.remain)} / {formatNumber(resource.total)}</div>
                          <div style={{ fontSize: 11, color: 'var(--dsw-alias-label-secondary)', marginTop: 2 }}>{t('accountCardUsed', { used: formatNumber(resource.used) })}</div>
                        </div>
                      </div>
                      <div className={css.progressTrack} style={{ marginTop: 6 }}>
                        <div className={css.progressFill} style={{ width: `${percent}%` }} />
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
            <button type="button" className={css.button} style={{ marginTop: 14 }} onClick={() => { setResourcesOpen(false) }}>
              {t('collapse')}
            </button>
          </div>
        </div>
      ) : null}
    </article>
  )
}

const dialogBackdropStyle: CSSProperties = {
  position: 'fixed', inset: 0, zIndex: 1000,
  background: 'var(--dsw-alias-bg-mask-1, rgba(0,0,0,0.32))',
  backdropFilter: 'var(--dsw-mask-blur, none)',
  display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24,
}
const dialogStyle: CSSProperties = {
  boxSizing: 'border-box', width: 'min(440px, 100%)', padding: 20,
  borderRadius: 'var(--dsw-radius-panel)',
  background: 'var(--dsw-alias-bg-layer-2)',
  boxShadow: 'var(--dsw-elevation-prominent, 0 8px 24px rgba(0,0,0,0.16))',
  fontSize: 13, lineHeight: '22px', color: 'var(--dsw-alias-label-secondary)',
}

/** Format an epoch-ms time as `HH:MM`. */
function formatTime(ms: number): string {
  const date = new Date(ms)
  if (Number.isNaN(date.getTime())) return '—'
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`
}

/** The account grid: a "sign in" button plus one card per stored account. */
export function AccountCards({ accounts, onChanged, t }: {
  accounts: readonly CodeBuddyWebAccount[]
  onChanged: () => void
  t: AccountCardInjected['t']
}): React.ReactNode {
  const [loginState, setLoginState] = useState<{ phase: 'idle' } | { phase: 'starting' } | { phase: 'polling'; authUrl: string; state: string } | { phase: 'done'; error?: string }>({ phase: 'idle' })
  const [loginProvider, setLoginProvider] = useState<'codebuddy-cli' | 'trae'>('codebuddy-cli')
  const [importOpen, setImportOpen] = useState(false)
  const [importState, setImportState] = useState<
    { phase: 'idle' } | { phase: 'busy' } | { phase: 'done'; error?: string }
  >({ phase: 'idle' })
  const [importRefresh, setImportRefresh] = useState('')
  const [importAccess, setImportAccess] = useState('')
  const [importDomain, setImportDomain] = useState<'cn' | 'global'>('cn')
  const [batchRunning, setBatchRunning] = useState(false)
  const [batchNote, setBatchNote] = useState<string | undefined>(undefined)
  const mounted = useRef(true)

  useEffect(() => {
    mounted.current = true
    return () => { mounted.current = false }
  }, [])

  // Polling loop: when a login is in flight, poll every 5 seconds.
  useEffect(() => {
    if (loginState.phase !== 'polling') return
    const controller = new AbortController()
    const startTime = Date.now()
    const poll = async (): Promise<void> => {
      if (Date.now() - startTime > 5 * 60 * 1000) {
        if (mounted.current) setLoginState({ phase: 'done', error: t('accountLoginTimeout') })
        return
      }
      try {
        const response = await fetch(CODEBUDDY_LOGIN_POLL_PATH, {
          method: 'POST',
          headers: { 'content-type': 'application/json', accept: 'application/json' },
          credentials: 'same-origin',
          body: JSON.stringify({ state: loginState.state }),
          ...controller.signal.aborted ? {} : { signal: controller.signal },
        })
        const body = await response.json().catch(() => undefined) as CodeBuddyLoginPollResult | undefined
        if (body === undefined) return
        if (body.done) {
          if (body.error !== undefined) {
            if (mounted.current) setLoginState({ phase: 'done', error: t('accountLoginFailed', { message: body.error }) })
          } else {
            if (mounted.current) setLoginState({ phase: 'idle' })
            onChanged()
          }
          return
        }
      } catch {
        // Network error — keep polling.
      }
      await new Promise(resolve => setTimeout(resolve, 5000))
      if (!controller.signal.aborted && mounted.current) void poll()
    }
    void poll()
    return () => { controller.abort() }
  }, [loginState, onChanged, t])

  const startLogin = async (): Promise<void> => {
    setLoginState({ phase: 'starting' })
    try {
      const response = await fetch(CODEBUDDY_LOGIN_START_PATH, {
        method: 'POST',
        headers: { 'content-type': 'application/json', accept: 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ provider: loginProvider }),
      })
      const body = await response.json().catch(() => undefined) as CodeBuddyLoginStartResult | undefined
      if (response.ok && body?.ok === true && body.account !== undefined) {
        setLoginState({ phase: 'idle' })
        onChanged()
        return
      }
      if (body === undefined || !body.ok || body.authUrl === undefined || body.state === undefined) {
        const error = body?.error ?? `HTTP ${response.status}`
        setLoginState({ phase: 'done', error: t('accountLoginFailed', { message: error }) })
        return
      }
      window.open(body.authUrl, '_blank', 'noopener')
      setLoginState({ phase: 'polling', authUrl: body.authUrl, state: body.state })
    } catch (cause: unknown) {
      setLoginState({ phase: 'done', error: t('accountLoginFailed', { message: cause instanceof Error ? cause.message : t('requestFailed') }) })
    }
  }

  /**
   * Submit the pasted token pair.
   *
   * The form stays open on failure and keeps the user's input, so a mistyped
   * token can be corrected without re-pasting everything; it closes only once
   * the Host reports the account was stored.
   */
  const submitImport = async (): Promise<void> => {
    const refreshToken = importRefresh.trim()
    if (refreshToken === '') {
      setImportState({ phase: 'done', error: t('accountImportNeedRefresh') })
      return
    }
    setImportState({ phase: 'busy' })
    try {
      const response = await fetch(CODEBUDDY_IMPORT_ACCOUNT_PATH, {
        method: 'POST',
        headers: { 'content-type': 'application/json', accept: 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({
          refreshToken,
          ...importAccess.trim() === '' ? {} : { accessToken: importAccess.trim() },
          domain: importDomain === 'global' ? 'workbuddy.ai' : 'www.codebuddy.cn',
        }),
      })
      const body = await response.json().catch(() => undefined) as CodeBuddyImportAccountResult | undefined
      if (body === undefined) {
        setImportState({ phase: 'done', error: `HTTP ${response.status}` })
        return
      }
      if (!body.ok) {
        setImportState({ phase: 'done', error: t('accountImportFailed', { message: body.error ?? `HTTP ${response.status}` }) })
        return
      }
      if (!mounted.current) return
      // Clear the tokens from component state as soon as they are stored.
      setImportRefresh('')
      setImportAccess('')
      setImportState({ phase: 'idle' })
      setImportOpen(false)
      onChanged()
    } catch (cause: unknown) {
      setImportState({
        phase: 'done',
        error: t('accountImportFailed', {
          message: cause instanceof Error ? cause.message : t('requestFailed'),
        }),
      })
    }
  }

  const pendingCheckIn = accounts.filter(account => account.checkedInToday !== true)
  const runCheckInAll = async (): Promise<void> => {
    if (batchRunning || pendingCheckIn.length === 0) return
    setBatchRunning(true)
    setBatchNote(undefined)
    let ok = 0
    let already = 0
    let failed = 0
    for (const account of pendingCheckIn) {
      try {
        const response = await fetch(CODEBUDDY_CHECKIN_PATH, {
          method: 'POST',
          headers: { 'content-type': 'application/json', accept: 'application/json' },
          credentials: 'same-origin',
          body: JSON.stringify({ id: account.id }),
        })
        if (!response.ok) {
          failed += 1
          continue
        }
        const body: unknown = await response.json().catch(() => undefined)
        const status = (body as CodeBuddyCheckInOutcome | undefined)?.status
        if (status === 'ok') ok += 1
        else if (status === 'already') already += 1
        else failed += 1
      } catch {
        failed += 1
      }
    }
    if (mounted.current) {
      setBatchRunning(false)
      setBatchNote(t('checkInAllSummary', {
        ok: String(ok),
        already: String(already),
        failed: String(failed),
      }))
    }
    onChanged()
  }

  return (
    <div className={css.group}>
      {accounts.length > 0 ? (
        <>
          <div className={css.accountToolbar}>
          <p className={css.rowHint} style={{ margin: 0 }}>{t('accountPanelHint')}</p>
          <div className={css.toolbarActions}>
            {accounts.length > 0 ? (
              <button
                type="button"
                className={cx(css.button, css.buttonCompact)}
                disabled={batchRunning || pendingCheckIn.length === 0}
                onClick={() => { void runCheckInAll() }}
              >
                {batchRunning
                  ? t('checkingIn')
                  : pendingCheckIn.length === 0 ? t('checkInAllDone') : t('checkInAll')}
              </button>
            ) : null}
            <select
              aria-label={t('accountLoginProvider')}
              value={loginProvider}
              disabled={loginState.phase === 'starting' || loginState.phase === 'polling'}
              onChange={event => { setLoginProvider(event.target.value === 'trae' ? 'trae' : 'codebuddy-cli') }}
              className={css.select}
            >
              <option value="codebuddy-cli">CodeBuddy</option>
              <option value="trae">{t('accountProviderTrae')}</option>
            </select>
            <button
              type="button"
              className={cx(css.button, css.buttonCompact)}
              onClick={() => {
                setImportOpen(open => !open)
                setImportState({ phase: 'idle' })
              }}
            >
              {t('accountImportOpen')}
            </button>
            <button
              type="button"
              className={cx(css.button, css.buttonPrimary, css.buttonCompact)}
              disabled={loginState.phase === 'starting' || loginState.phase === 'polling'}
              onClick={() => { void startLogin() }}
            >
              {loginState.phase === 'starting'
                ? t('accountLoginStarting')
                : loginState.phase === 'polling'
                  ? t('accountLoginPolling')
                  : loginProvider === 'trae' ? t('accountCardAddTrae') : t('accountCardAdd')}
            </button>
          </div>
          </div>
          {batchNote === undefined ? null : <p className={css.rowHint} style={{ margin: 0 }} role="status">{batchNote}</p>}
        </>
      ) : null}
      {importOpen ? (
        <div className={css.card}>
          <div className={css.formGrid}>
            <p className={css.rowHint} style={{ margin: 0 }}>{t('accountImportHint')}</p>
            <label className={css.field}>
              <span className={css.fieldLabel}>{t('accountImportRefreshLabel')}</span>
              <textarea
                className={css.textarea}
                value={importRefresh}
                onChange={event => { setImportRefresh(event.target.value) }}
                rows={3}
                spellCheck={false}
                autoComplete="off"
                disabled={importState.phase === 'busy'}
              />
            </label>
            <label className={css.field}>
              <span className={css.fieldLabel}>{t('accountImportAccessLabel')}</span>
              <textarea
                className={css.textarea}
                value={importAccess}
                onChange={event => { setImportAccess(event.target.value) }}
                rows={3}
                spellCheck={false}
                autoComplete="off"
                placeholder={t('accountImportAccessPlaceholder')}
                disabled={importState.phase === 'busy'}
              />
            </label>
            <label className={css.field}>
              <span className={css.fieldLabel}>{t('accountImportDomainLabel')}</span>
              <select
                className={css.select}
                value={importDomain}
                onChange={event => { setImportDomain(event.target.value === 'global' ? 'global' : 'cn') }}
                disabled={importState.phase === 'busy'}
              >
                <option value="cn">{t('accountImportDomainCn')}</option>
                <option value="global">{t('accountImportDomainGlobal')}</option>
              </select>
            </label>
            <div className={css.formActions}>
              <button
                type="button"
                className={cx(css.button, css.buttonPrimary)}
                disabled={importState.phase === 'busy'}
                onClick={() => { void submitImport() }}
              >
                {importState.phase === 'busy' ? t('accountImportSubmitting') : t('accountImportSubmit')}
              </button>
              <button
                type="button"
                className={css.button}
                disabled={importState.phase === 'busy'}
                onClick={() => {
                  setImportOpen(false)
                  setImportState({ phase: 'idle' })
                }}
              >
                {t('accountImportCancel')}
              </button>
            </div>
            {importState.phase === 'busy' ? (
              <p className={css.rowHint} style={{ margin: 0 }}>{t('accountImportWorking')}</p>
            ) : null}
            {importState.phase === 'done' && importState.error !== undefined ? (
              <p className={css.bodyError} style={{ margin: 0 }}>{importState.error}</p>
            ) : null}
            <p className={css.rowHint} style={{ margin: 0 }}>{t('accountImportStoredNote')}</p>
          </div>
        </div>
      ) : null}
      {loginState.phase === 'polling' ? (
        <p className={css.rowHint} style={{ margin: 0 }}>
          {t('accountLoginPolling')}{' '}
          <button type="button" className={cx(css.button, css.buttonCompact)} onClick={() => { window.open(loginState.authUrl, '_blank', 'noopener') }}>
            {t('accountLoginOpen')}
          </button>
        </p>
      ) : null}
      {loginState.phase === 'done' && loginState.error !== undefined ? (
        <p className={css.bodyError} style={{ margin: 0 }}>{loginState.error}</p>
      ) : null}
      {accounts.length === 0 ? (
        <div className={css.emptyState}>
          <span className={css.emptyAvatar}><UserGlyph /></span>
          <p className={css.emptyTitle}>{t('accountPanelHeading')}</p>
          <p className={css.emptyDesc}>{t('accountCardNoAccounts')}</p>
          <div className={css.emptyActions}>
            <select
              aria-label={t('accountLoginProvider')}
              value={loginProvider}
              disabled={loginState.phase === 'starting' || loginState.phase === 'polling'}
              onChange={event => { setLoginProvider(event.target.value === 'trae' ? 'trae' : 'codebuddy-cli') }}
              className={css.select}
            >
              <option value="codebuddy-cli">CodeBuddy</option>
              <option value="trae">{t('accountProviderTrae')}</option>
            </select>
            <button
              type="button"
              className={cx(css.button, css.buttonSecondary, css.buttonCompact)}
              onClick={() => {
                setImportOpen(open => !open)
                setImportState({ phase: 'idle' })
              }}
            >
              {t('accountImportOpen')}
            </button>
            <button
              type="button"
              className={cx(css.button, css.buttonPrimary)}
              disabled={loginState.phase === 'starting' || loginState.phase === 'polling'}
              onClick={() => { void startLogin() }}
            >
              {loginState.phase === 'starting'
                ? t('accountLoginStarting')
                : loginState.phase === 'polling'
                  ? t('accountLoginPolling')
                  : loginProvider === 'trae' ? t('accountCardAddTrae') : t('accountCardAdd')}
            </button>
          </div>
        </div>
      ) : (
        <div className={css.accountGrid}>
          {accounts.map(account => (
            <AccountCard key={account.id} account={account} onChanged={onChanged} t={t} />
          ))}
        </div>
      )}
    </div>
  )
}
