/** CodeBuddy status card: the body shared by the Plugins page and the Settings tab. */

import { useCallback, useEffect, useId, useRef, useState } from 'react'
import type { CSSProperties } from 'react'
import type { PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots'
import {
  CODEBUDDY_AUTO_CHECK_IN_PATH,
  CODEBUDDY_CATALOG_REFRESH_PATH,
  CODEBUDDY_CHECKIN_PATH,
  CODEBUDDY_DOCK_PREFERENCE_PATH,
  CODEBUDDY_DOCK_SEGMENTS,
  CODEBUDDY_MODELS_PATH,
  CODEBUDDY_STATUS_PATH,
} from '../status-paths.ts'
import type {
  CodeBuddyAutoCheckIn,
  CodeBuddyCatalogSource,
  CodeBuddyCheckInOutcome,
  CodeBuddyDockSegment,
  CodeBuddyWebModelBadge,
  CodeBuddyWebModelSelection,
  CodeBuddyWebStatus,
} from '../status-paths.ts'
import type { CodeBuddySettingsKey } from './locales.ts'
import { DEFAULT_DOCK_SEGMENTS } from './credit-line.ts'
import css from './CodeBuddyPluginCard.module.css'
import { AccountCards } from './AccountCard.tsx'
import { CodeBuddyEntriesTab } from './CodeBuddyEntriesTab.tsx'
import { CreditStatsPanel, AccountFilterMenu } from './CreditStatsPanel.tsx'
import { ChevronDown, Switch } from './ui.tsx'

/** Localized copy injected by the browser-plugin registration. */
export interface CodeBuddyPluginCardInjected {
  t: (key: CodeBuddySettingsKey, params?: Record<string, unknown>) => string
}

/**
 * The daily check-in preference. Both writes carry only the field being
 * changed, so toggling the switch never resets a chosen time and editing the
 * time never enables the schedule.
 */
function AutoCheckInSetting({ value, writable, onSaved, t }: {
  /** Host value; undefined means the document predates the setting. */
  value: CodeBuddyAutoCheckIn | undefined
  writable: boolean
  onSaved: () => void
  t: CodeBuddyPluginCardInjected['t']
}): React.ReactNode {
  const enabled = value?.enabled === true
  const storedTime = value?.time ?? '09:00'
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | undefined>(undefined)
  const [saved, setSaved] = useState(false)
  const [draft, setDraft] = useState<string | undefined>(undefined)
  const timeId = useId()
  const time = draft ?? storedTime

  const save = async (patch: { enabled?: boolean; time?: string }): Promise<void> => {
    setBusy(true)
    setError(undefined)
    setSaved(false)
    try {
      const response = await fetch(CODEBUDDY_AUTO_CHECK_IN_PATH, {
        method: 'POST',
        headers: { 'content-type': 'application/json', accept: 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify(patch),
      })
      if (!response.ok) {
        const detail: unknown = await response.json().catch(() => undefined)
        const message = typeof (detail as { error?: unknown } | undefined)?.error === 'string'
          ? (detail as { error: string }).error
          : `HTTP ${String(response.status)}`
        throw new Error(message)
      }
      setDraft(undefined)
      setSaved(true)
      onSaved()
    } catch (cause: unknown) {
      setError(cause instanceof Error ? cause.message : t('requestFailed'))
    } finally {
      setBusy(false)
    }
  }

  const disabled = !writable || busy
  return (
    <div className={css.group}>
      <h3 className={css.groupTitle}>{t('autoCheckInHeading')}</h3>
      <div className={css.card}>
        <div className={css.row}>
          <span className={css.rowText}>
            <span className={css.rowTitle}>{t('autoCheckInLabel')}</span>
            <span className={css.rowHint}>{t('autoCheckInHint')}</span>
          </span>
          <Switch
            checked={enabled}
            disabled={disabled}
            label={t('autoCheckInLabel')}
            onChange={(next) => { void save({ enabled: next }) }}
          />
        </div>
        <div className={css.row}>
          <label className={css.fieldLabel} htmlFor={timeId}>{t('autoCheckInTimeLabel')}</label>
          <input
            id={timeId}
            type="time"
            className={css.select}
            value={time}
            disabled={disabled || !enabled}
            onChange={(event) => {
              const next = event.currentTarget.value
              setSaved(false)
              setError(undefined)
              setDraft(next === storedTime ? undefined : next)
              if (next === '' || !/^([01]\d|2[0-3]):[0-5]\d$/u.test(next) || next === storedTime) return
              void save({ time: next })
            }}
            onBlur={() => {
              if (draft === undefined) return
              if (!/^([01]\d|2[0-3]):[0-5]\d$/u.test(draft)) setDraft(undefined)
            }}
          />
        </div>
      </div>
      {saved ? <p className={css.rowHint} role="status">{t('autoCheckInSaved')}</p> : null}
      {writable ? null : <p className={css.rowHint}>{t('autoCheckInReadOnly')}</p>}
      {error === undefined ? null : <p className={css.bodyError}>{t('autoCheckInFailed', { message: error })}</p>}
    </div>
  )
}

/**
 * Props delivered by the plugin-configuration tab.
 *
 * The slot is a keyed list whose owner contributes nothing, and DSH renamed it
 * from `settings.plugin.item` to `settings.plugins.tab` in 0.1.7 while declaring
 * no shared props for either name. Typing against the root slot therefore keeps
 * one bundle building against both generations; the injected locale copy stays
 * optional so a host that omits it still renders its own defaults.
 */
export type CodeBuddyPluginCardProps =
  PropsRuntime<'root'>
  & Partial<CodeBuddyPluginCardInjected>

const POLL_INTERVAL_MS = 60_000

/**
 * Join CSS-module class names, skipping empties. The css-module declaration
 * types every lookup as `string | undefined` under noUncheckedIndexedAccess
 * (the host package sits behind clsx's tolerant signature; this card avoids
 * the extra dependency with the same two-line helper).
 */
function cx(...names: Array<string | undefined>): string {
  return names.filter(name => name !== undefined && name !== '').join(' ')
}

/** Localize an upstream promotional badge label, with an unknown-badge fallback. */
function modelBadgeLabel(badge: string, t: CodeBuddyPluginCardInjected['t']): string {
  if (badge === '限时免费') return t('badgeLimitedFree')
  if (badge === '夜间折扣') return t('badgeNightDiscount')
  return badge
}

function formatNumber(value: number): string {
  return new Intl.NumberFormat(undefined).format(value)
}

function progressFillStyle(percent: number): CSSProperties {
  return { width: `${Math.max(0, Math.min(100, percent))}%` }
}

/** One billing package as a labeled progress bar. */
function CreditBar({ label, remain, size, t }: {
  label: string
  remain: number
  size: number
  t: CodeBuddyPluginCardInjected['t']
}): React.ReactNode {
  const detail = size > 0 ? t('exactRemaining', { remain: formatNumber(remain), size: formatNumber(size) }) : t('creditPackageUnknownSize', { remain: formatNumber(remain) })
  const percent = size > 0 ? (remain / size) * 100 : 100
  const display = new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 }).format(percent)
  return (
    <div>
      <div className={css.quotaLabel}>
        <span>{label}</span>
        <span>{t('percentRemaining', { percent: display })}</span>
      </div>
      <div
        className={css.progressTrack}
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
      >
        <div className={css.progressFill} style={progressFillStyle(percent)} />
      </div>
      <p className={css.bodyText}>{detail}</p>
    </div>
  )
}

/**
 * One model offer row: name, promotional badges, and the billing rate.
 */
function ModelOfferRow({ model, t }: {
  model: CodeBuddyWebModelBadge
  t: CodeBuddyPluginCardInjected['t']
}): React.ReactNode {
  return (
    <div className={cx(css.listRow, css.listRowStatic)}>
      <span className={css.listText}>
        <span className={css.listTitle}>{model.name}</span>
        {model.credits === undefined ? null : <span className={css.listHint}>{t('rate', { rate: model.credits })}</span>}
      </span>
      <span className={css.listMeta}>
        {model.badges?.map(badge => (
          <span key={badge} className={css.badge}>{modelBadgeLabel(badge, t)}</span>
        ))}
        {model.free === true ? <span className={css.badge}>{t('freeModel')}</span> : null}
      </span>
    </div>
  )
}

/**
 * The enabled-model checkbox list.
 *
 * The draft lives here rather than in the parent's status state because the
 * card polls the status route every minute while open: folding the selection
 * into that polled document would overwrite a half-made choice each time a poll
 * landed. The draft seeds from the Host's answer, survives polls, and is
 * re-seeded only when the user saves or the Host's own selection changes.
 */
function ModelSelection({ selection, catalogSource, onSaved, t }: {
  selection: CodeBuddyWebModelSelection
  /** Where the catalog came from; the static fallback gets a warning banner. */
  catalogSource?: CodeBuddyCatalogSource | undefined
  /** Ask the card to re-read the status document after a landed write. */
  onSaved?: () => void
  t: CodeBuddyPluginCardInjected['t']
}): React.ReactNode {
  const hostKey = selection.choices.filter(choice => choice.enabled).map(choice => choice.id).join(',')
  const [draft, setDraft] = useState<readonly string[]>(() =>
    selection.choices.filter(choice => choice.enabled).map(choice => choice.id))
  const [seeded, setSeeded] = useState(hostKey)
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [savedKey, setSavedKey] = useState<string | undefined>(undefined)
  const [error, setError] = useState<string | undefined>(undefined)

  if (seeded !== hostKey) {
    setSeeded(hostKey)
    setDraft(selection.choices.filter(choice => choice.enabled).map(choice => choice.id))
    setSaved(hostKey === savedKey)
  }

  const checked = new Set(draft)
  const all = selection.choices.length
  const wire: readonly string[] = draft.length === all ? [] : draft
  const stored = selection.choices.filter(choice => choice.enabled).map(choice => choice.id)
  const dirty = selection.restricted
    ? draft.length !== stored.length || draft.some(id => !stored.includes(id))
    : draft.length !== all

  const toggle = (id: string): void => {
    setSaved(false)
    setError(undefined)
    setDraft(current => current.includes(id) ? current.filter(entry => entry !== id) : [...current, id])
  }

  const save = async (): Promise<void> => {
    setSaving(true)
    setError(undefined)
    try {
      const response = await fetch(CODEBUDDY_MODELS_PATH, {
        method: 'POST',
        headers: { 'content-type': 'application/json', accept: 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ enabledModels: wire }),
      })
      if (!response.ok) {
        const detail: unknown = await response.json().catch(() => undefined)
        const message = typeof (detail as { error?: unknown } | undefined)?.error === 'string'
          ? (detail as { error: string }).error
          : `HTTP ${String(response.status)}`
        throw new Error(message)
      }
      const body: unknown = await response.json().catch(() => undefined)
      const landed = (body as { selection?: CodeBuddyWebModelSelection } | undefined)?.selection
      setSavedKey(landed === undefined
        ? undefined
        : landed.choices.filter(choice => choice.enabled).map(choice => choice.id).join(','))
      setSaved(true)
      onSaved?.()
    } catch (cause: unknown) {
      setError(cause instanceof Error ? cause.message : t('requestFailed'))
    } finally {
      setSaving(false)
    }
  }

  const disabled = !selection.writable || saving
  return (
    <div className={css.group}>
      <h3 className={css.groupTitle}>{t('tabModels')}</h3>
      <div className={css.card}>
        <div className={css.cardCaption}>
          {catalogSource === 'fallback' ? (
            <p className={css.bodyError} style={{ margin: 0 }}>{t('catalogFallbackNotice')}</p>
          ) : null}
          {selection.staleIds === undefined ? null : (
            <p className={css.bodyError} style={{ margin: 0 }}>
              {t('optionalModelsStale', {
                count: String(selection.staleIds.length),
                ids: selection.staleIds.join(', '),
              })}
            </p>
          )}
          <p className={css.rowHint}>
            {selection.restricted ? t('optionalModelsHint') : t('optionalModelsAllHint')}
          </p>
          {catalogSource === undefined ? null : (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginTop: 8 }}>
              <CatalogRefreshButton onRefreshed={onSaved} t={t} />
            </div>
          )}
        </div>
        <div className={css.choiceList}>
          {selection.choices.map(choice => (
            <label
              key={choice.id}
              className={disabled ? cx(css.choiceRow, css.choiceRowDisabled) : cx(css.choiceRow)}
            >
              <span className={css.checkControl}>
                <input
                  type="checkbox"
                  className={css.checkbox}
                  checked={checked.has(choice.id)}
                  disabled={disabled}
                  onChange={() => { toggle(choice.id) }}
                />
                <svg className={css.checkMark} viewBox="0 0 12 12" aria-hidden="true" focusable="false">
                  <path d="M2.5 6.2l2.4 2.4 4.6-4.9" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </span>
              <span className={css.choiceName}>{choice.name}</span>
              <span className={css.choiceMeta}>
                {choice.badges?.map(badge => (
                  <span key={badge} className={css.badge}>{modelBadgeLabel(badge, t)}</span>
                ))}
                {choice.credits === undefined ? null : <span>{t('rate', { rate: choice.credits })}</span>}
              </span>
            </label>
          ))}
        </div>
        <div className={css.choiceActions}>
          <button
            type="button"
            className={cx(css.button, css.buttonPrimary)}
            disabled={disabled || !dirty}
            onClick={() => { void save() }}
          >
            {saving ? t('optionalModelsSaving') : t('optionalModelsSave')}
          </button>
          <button
            type="button"
            className={cx(css.button, css.buttonCompact)}
            disabled={disabled || draft.length === all}
            onClick={() => {
              setSaved(false)
              setDraft(selection.choices.map(choice => choice.id))
            }}
          >
            {t('optionalModelsSelectAll')}
          </button>
          <button
            type="button"
            className={cx(css.button, css.buttonCompact)}
            disabled={disabled || draft.length === 0}
            onClick={() => {
              setSaved(false)
              setDraft([])
            }}
          >
            {t('optionalModelsClear')}
          </button>
          {saved && !dirty ? <span className={css.hintInline} role="status">{t('optionalModelsSaved')}</span> : null}
        </div>
      </div>
      {!selection.writable ? <p className={css.rowHint}>{t('optionalModelsReadOnly')}</p> : null}
      {selection.writable && draft.length === 0
        ? <p className={css.rowHint}>{t('optionalModelsEmptyWarning')}</p>
        : null}
      {error === undefined ? null : <p className={css.bodyError}>{t('optionalModelsSaveFailed', { message: error })}</p>}
    </div>
  )
}

/**
 * The manual catalog refresh button.
 *
 * The catalog keeps itself fresh (retry with backoff, then a TTL), but a user
 * who just logged in or fixed a network problem should not have to wait for
 * the timer: this runs one attempt immediately and re-reads the status
 * document on success. The answer is deliberately not trusted for the new
 * catalog itself — the status read is the single source of truth.
 */
function CatalogRefreshButton({ onRefreshed, t }: {
  /** Re-read the status document after a successful attempt. */
  onRefreshed?: (() => void) | undefined
  t: CodeBuddyPluginCardInjected['t']
}): React.ReactNode {
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState<string | undefined>(undefined)
  const [done, setDone] = useState(false)

  const run = async (): Promise<void> => {
    setBusy(true)
    setFailed(undefined)
    setDone(false)
    try {
      const response = await fetch(CODEBUDDY_CATALOG_REFRESH_PATH, {
        method: 'POST',
        headers: { 'content-type': 'application/json', accept: 'application/json' },
        credentials: 'same-origin',
        body: '{}',
      })
      const body: unknown = await response.json().catch(() => undefined)
      const ok = (body as { ok?: unknown } | undefined)?.ok
      const message = (body as { error?: unknown } | undefined)?.error
      if (!response.ok || ok !== true) {
        throw new Error(typeof message === 'string' ? message : `HTTP ${String(response.status)}`)
      }
      setDone(true)
      onRefreshed?.()
    } catch (cause: unknown) {
      setFailed(cause instanceof Error ? cause.message : t('requestFailed'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <button type="button" className={cx(css.button, css.buttonCompact)} disabled={busy} onClick={() => { void run() }}>
        {busy ? t('catalogRefreshing') : t('catalogRefresh')}
      </button>
      {done ? <span className={css.hintInline} role="status">{t('catalogRefreshed')}</span> : null}
      {failed === undefined ? null : <span className={css.bodyError} style={{ margin: 0 }}>{t('catalogRefreshFailed', { message: failed })}</span>}
    </>
  )
}

/** The horizontal tab names rendered in the card body. */
type CardTab = 'accounts' | 'models' | 'stats' | 'remaining' | 'entries'

/**
 * The composer-line preference: whether the row shows on a foreign provider,
 * and which pieces it renders.
 *
 * Two independent choices share one block rather than two headings:
 *
 * - Visibility (#6): the dock row is shared with the host's session-stats strip,
 *   so while a non-CodeBuddy provider is selected it costs width without
 *   carrying any credit figure. Whether that trade is worth it depends on the
 *   window, so the choice is the operator's.
 * - Segments (#14): `provider` is the only place the provider name appears —
 *   the composer's own picker shows the model but not where it comes from — so
 *   it stays on by default. `model` repeats that picker and is off by default;
 *   it was the segment pushing the host's stats into ellipsis. `credit` is the
 *   row's purpose. `rate` only renders when the catalog knows the multiplier.
 *
 * Every write sends the whole segment set (the Host persists it in render
 * order), and the block re-seeds from the answer instead of trusting the
 * optimistic flip.
 */
function DockPreference({ value, segments, writable, onSaved, t }: {
  /** Host value; undefined means the document predates the switch. */
  value: boolean | undefined
  /** Host segments; undefined means the document predates the option. */
  segments: readonly CodeBuddyDockSegment[] | undefined
  writable: boolean
  /** Ask the card to re-read the status document after a landed write. */
  onSaved?: () => void
  t: CodeBuddyPluginCardInjected['t']
}): React.ReactNode {
  // An untouched install keeps the row and the schema default segments.
  const hostVisible = value ?? true
  const hostSegments = segments === undefined ? DEFAULT_DOCK_SEGMENTS : segments
  const [checked, setChecked] = useState(hostVisible)
  const [chosen, setChosen] = useState<readonly CodeBuddyDockSegment[]>(hostSegments)
  const [seededVisible, setSeededVisible] = useState(hostVisible)
  const [seededSegments, setSeededSegments] = useState(hostSegments.join(','))
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState<string | undefined>(undefined)

  // Re-seed when the host document changes under us (another tab, a refresh).
  const segmentsKey = hostSegments.join(',')
  if (seededVisible !== hostVisible && !saving) {
    setSeededVisible(hostVisible)
    setChecked(hostVisible)
  }
  if (seededSegments !== segmentsKey && !saving) {
    setSeededSegments(segmentsKey)
    setChosen(hostSegments)
  }

  const post = async (body: Record<string, unknown>): Promise<void> => {
    const response = await fetch(CODEBUDDY_DOCK_PREFERENCE_PATH, {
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
    // Re-seed from the answer rather than trusting the optimistic flip.
    const answer: unknown = await response.json().catch(() => undefined)
    const landedVisible = (answer as { showDockOnOtherProviders?: unknown } | undefined)?.showDockOnOtherProviders
    if (typeof landedVisible === 'boolean') {
      setChecked(landedVisible)
      setSeededVisible(landedVisible)
    }
    const landedSegments = (answer as { dockSegments?: unknown } | undefined)?.dockSegments
    if (Array.isArray(landedSegments)) {
      const known = landedSegments.filter(
        (item): item is CodeBuddyDockSegment =>
          typeof item === 'string' && (CODEBUDDY_DOCK_SEGMENTS as readonly string[]).includes(item),
      )
      setChosen(known)
      setSeededSegments(known.join(','))
    }
  }

  const saveVisibility = async (next: boolean): Promise<void> => {
    const previous = checked
    setChecked(next)
    setSaving(true)
    setSaved(false)
    setError(undefined)
    try {
      await post({ showDockOnOtherProviders: next })
      setSaved(true)
      onSaved?.()
    } catch (cause: unknown) {
      setChecked(previous)
      setError(cause instanceof Error ? cause.message : t('requestFailed'))
    } finally {
      setSaving(false)
    }
  }

  const toggleSegment = async (segment: CodeBuddyDockSegment, on: boolean): Promise<void> => {
    const previous = chosen
    // Keep render order regardless of click order, so the checkbox list and the
    // composed line always read the same way.
    const next = CODEBUDDY_DOCK_SEGMENTS.filter(name =>
      name === segment ? on : chosen.includes(name))
    setChosen(next)
    setSaving(true)
    setSaved(false)
    setError(undefined)
    try {
      await post({ dockSegments: [...next] })
      setSaved(true)
      onSaved?.()
    } catch (cause: unknown) {
      setChosen(previous)
      setError(cause instanceof Error ? cause.message : t('requestFailed'))
    } finally {
      setSaving(false)
    }
  }

  const segmentLabel: Record<CodeBuddyDockSegment, CodeBuddySettingsKey> = {
    credit: 'dockSegmentCredit',
    provider: 'dockSegmentProvider',
    model: 'dockSegmentModel',
    rate: 'dockSegmentRate',
  }

  return (
    <div className={css.group}>
      <h3 className={css.groupTitle}>{t('dockPreferenceHeading')}</h3>
      <div className={css.card}>
        <div className={css.row}>
          <span className={css.rowText}>
            <span className={css.rowTitle}>{t('dockPreferenceLabel')}</span>
            <span className={css.rowHint}>{t('dockPreferenceHint')}</span>
          </span>
          <Switch
            checked={checked}
            disabled={!writable || saving}
            label={t('dockPreferenceLabel')}
            onChange={(next) => { void saveVisibility(next) }}
          />
        </div>
        <div className={css.row}>
          <span className={css.rowText}>
            <span className={css.rowHint}>{t('dockSegmentsHint')}</span>
          </span>
        </div>
        {CODEBUDDY_DOCK_SEGMENTS.map(segment => (
          <div key={segment} className={css.row}>
            <span className={css.rowText}>
              <span className={css.rowTitle}>{t(segmentLabel[segment])}</span>
            </span>
            <Switch
              checked={chosen.includes(segment)}
              disabled={!writable || saving}
              label={t(segmentLabel[segment])}
              onChange={(on) => { void toggleSegment(segment, on) }}
            />
          </div>
        ))}
        <div className={css.row}>
          <span className={css.rowText}>
            <span className={css.rowHint}>{t('dockSegmentsEmpty')}</span>
          </span>
        </div>
      </div>
      {saving ? <p className={css.rowHint} role="status">{t('dockPreferenceSaving')}</p> : null}
      {saved && !saving ? <p className={css.rowHint} role="status">{t('dockPreferenceSaved')}</p> : null}
      {writable ? null : <p className={css.rowHint}>{t('dockPreferenceReadOnly')}</p>}
      {error === undefined ? null : <p className={css.bodyError}>{t('dockPreferenceSaveFailed', { message: error })}</p>}
    </div>
  )
}
/** Render CodeBuddy sign-in state and the tabbed panel as one expandable card. */
/**
 * The working body shared by both configuration surfaces.
 *
 * Owns the status read, the polling loop and the tab panels. The card below
 * mounts it inside a collapsible shell; `CodeBuddyConfigPage` mounts it
 * directly on the Plugins page. Extracted rather than duplicated so the two
 * surfaces cannot drift on what they show or when they poll.
 */
export function CodeBuddyConfigBody({ t }: { t: CodeBuddyPluginCardInjected['t'] }): React.ReactNode {
  if (t === undefined) throw new Error('CodeBuddy plugin card requires its translation function')
  // No `open` state here: this body IS the visible surface. The collapsible card
  // below decides whether to mount it at all, so mounting already means "show
  // me the data" — gating the read behind a local flag that nothing flips left
  // the Plugins-page view permanently stuck on its initial signed-out state.
  const [tab, setTab] = useState<CardTab>('accounts')
  const [status, setStatus] = useState<CodeBuddyWebStatus>({ status: 'signed-out' })
  const [busy, setBusy] = useState(false)
  const [remainingAccount, setRemainingAccount] = useState<string | null>(null)
  const mounted = useRef(true)
  const tabBaseId = useId()
  const tabRefs = useRef(new Map<CardTab, HTMLButtonElement>())

  useEffect(() => {
    mounted.current = true
    return () => { mounted.current = false }
  }, [])

  const refresh = useCallback(async (signal?: AbortSignal): Promise<void> => {
    try {
      const response = await fetch(CODEBUDDY_STATUS_PATH, {
        headers: { accept: 'application/json' },
        credentials: 'same-origin',
        ...signal === undefined ? {} : { signal },
      })
      const value: unknown = await response.json().catch(() => undefined)
      if (!response.ok) throw new Error(`HTTP ${response.status}`)
      if (mounted.current && signal?.aborted !== true) setStatus(value as CodeBuddyWebStatus)
    } catch (error: unknown) {
      if (mounted.current && signal?.aborted !== true) {
        setStatus({ status: 'error', message: error instanceof Error ? error.message : t('requestFailed') })
      }
    }
  }, [t])

  // Stable callback for child panels (AccountCards / CreditStatsPanel). Without
  // this, every parent render rebuilds the inline arrow, which re-triggers the
  // children's fetch/effect cycles (stats panel re-loads, login poll restarts).
  const handleChanged = useCallback((): void => { void refresh() }, [refresh])

  useEffect(() => {
    const controller = new AbortController()
    void refresh(controller.signal)
    return () => { controller.abort() }
  }, [refresh])

  useEffect(() => {
    if (status.status !== 'signed-in') return
    const controller = new AbortController()
    const timer = window.setInterval(() => { void refresh(controller.signal) }, POLL_INTERVAL_MS)
    return () => {
      window.clearInterval(timer)
      controller.abort()
    }
  }, [refresh, status.status])

  const manualRefresh = async (): Promise<void> => {
    setBusy(true)
    try {
      await refresh()
    } finally {
      if (mounted.current) setBusy(false)
    }
  }

  const title = t('title')
  const accounts = 'accounts' in status && status.accounts !== undefined ? status.accounts : []
  const signedIn = status.status === 'signed-in'
  // CodeBuddy statistics aggregate every CodeBuddy account. TRAE only exposes
  // its active account's partial summary, so show just that account for TRAE.
  const activeAccount = accounts.find(account => account.active)
  const statsAccounts = activeAccount?.provider === 'trae'
    ? [activeAccount]
    : accounts.filter(account => account.provider !== 'trae')
  // Remaining-credit tab: pick one account to inspect (defaults to the first).
  const remainingOptions = accounts.map(account => ({ accountId: account.id, accountName: account.nickname ?? account.uid ?? account.id }))
  const effectiveRemainingAccount = remainingAccount !== null && accounts.some(a => a.id === remainingAccount)
    ? remainingAccount
    : (accounts[0]?.id ?? null)
  const remainingCredits = effectiveRemainingAccount !== null
    ? accounts.find(a => a.id === effectiveRemainingAccount)?.credits
    : undefined
  // Packages whose remaining credit is zero are not bars; an account holding
  // only exhausted packages reads as empty, not as a blank card body.
  const remainingBars = remainingCredits === undefined
    ? []
    : remainingCredits.accounts.filter(account => account.remain > 0)

  const tabs: { key: CardTab; label: string }[] = [
    { key: 'accounts', label: t('tabAccounts') },
    { key: 'models', label: t('tabModels') },
    { key: 'stats', label: t('tabCreditStats') },
    { key: 'remaining', label: t('tabRemaining') },
    // The entry switches live here, as a fifth tab of the same strip, rather
    // than in a second tab bar above it: one strip is what every other surface
    // in this card uses, and a stacked pair read as two levels of navigation
    // when there is really one.
    { key: 'entries', label: t('tabEntries') },
  ]

  /**
   * Roving-tabindex keyboard model for the tab strip: arrows move selection and
   * focus, Home/End jump to the ends. Without it the strip is five buttons that
   * only Tab can traverse, and the off-screen fifth tab is unreachable.
   */
  const onTabKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>, index: number): void => {
    const keys = tabs.map(entry => entry.key)
    const last = keys.length - 1
    let next: number | undefined
    if (event.key === 'ArrowRight') next = index === last ? 0 : index + 1
    else if (event.key === 'ArrowLeft') next = index === 0 ? last : index - 1
    else if (event.key === 'Home') next = 0
    else if (event.key === 'End') next = last
    if (next === undefined) return
    event.preventDefault()
    const key = keys[next] as CardTab
    setTab(key)
    tabRefs.current.get(key)?.focus()
  }

  // The signed-in account name: the nickname when the upstream reports one,
  // the product name otherwise. The identity row keeps the same shape in every
  // state so the card never reflows when a poll flips it.
  const statusName = signedIn
    ? (status.nickname !== undefined && status.nickname !== '' ? status.nickname : 'CodeBuddy CLI')
    : status.status === 'error' ? t('requestFailed') : t('signedOut')
  const expiry = signedIn && status.expiresAt !== undefined
    ? t('accessTokenExpires', { time: new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(status.expiresAt)) })
    : undefined

  return (
    <div className={css.section}>
      <div className={css.card}>
        <div className={css.identityRow}>
          <span className={css.avatar} aria-hidden="true">{signedIn ? statusName.charAt(0).toUpperCase() : 'C'}</span>
          <span className={css.identityCopy}>
            <span className={css.identityName} role={status.status === 'error' ? 'status' : undefined}>
              {signedIn ? t('signedInAs', { nickname: statusName }) : statusName}
            </span>
            {expiry === undefined ? null : <span className={css.identityMeta}>{expiry}</span>}
          </span>
          <button
            type="button"
            className={cx(css.button, css.buttonCompact)}
            disabled={busy}
            onClick={() => { void manualRefresh() }}
          >
            {busy ? t('refreshing') : t('refresh')}
          </button>
        </div>
      </div>

      <div className={css.tabBar} role="tablist" aria-label={t('accountPanelHeading')}>
        {tabs.map((item, index) => (
          <button
            key={item.key}
            type="button"
            role="tab"
            id={`${tabBaseId}-tab-${item.key}`}
            aria-controls={`${tabBaseId}-panel-${item.key}`}
            aria-selected={tab === item.key}
            tabIndex={tab === item.key ? 0 : -1}
            ref={(element) => {
              if (element === null) tabRefs.current.delete(item.key)
              else tabRefs.current.set(item.key, element)
            }}
            className={cx(css.tab, tab === item.key ? css.tabActive : undefined)}
            onClick={() => { setTab(item.key) }}
            onKeyDown={(event) => { onTabKeyDown(event, index) }}
          >
            {item.label}
          </button>
        ))}
      </div>

      {tab === 'accounts' ? (
        <div role="tabpanel" id={`${tabBaseId}-panel-accounts`} aria-labelledby={`${tabBaseId}-tab-accounts`} className={css.panelStack}>
          <AutoCheckInSetting
            value={status.status === 'error' ? undefined : status.autoCheckIn}
            writable={status.status !== 'error' && status.autoCheckInWritable === true}
            onSaved={() => { void refresh() }}
            t={t}
          />
          <AccountCards
            accounts={accounts}
            onChanged={handleChanged}
            t={t as unknown as import('./AccountCard.tsx').AccountCardInjected['t']}
          />
        </div>
      ) : null}

      {tab === 'models' ? (
        <div role="tabpanel" id={`${tabBaseId}-panel-models`} aria-labelledby={`${tabBaseId}-tab-models`} className={css.panelStack}>
          {/*
            A plain configuration read, so it is offered regardless of sign-in
            state: the dock row is visible before anyone signs in too, and this
            is the only surface that can turn it off.
          */}
          <DockPreference
            value={status.status === 'error' ? undefined : status.showDockOnOtherProviders}
            segments={status.status === 'error' ? undefined : status.dockSegments}
            writable={status.status !== 'error'
              && status.showDockOnOtherProvidersWritable === true
              && status.dockSegmentsWritable === true}
            onSaved={() => { void refresh() }}
            t={t}
          />
          {signedIn && status.selection !== undefined ? (
            <ModelSelection selection={status.selection} catalogSource={status.catalogSource} onSaved={() => { void refresh() }} t={t} />
          ) : null}
          {signedIn && status.selection === undefined && status.modelsUnavailable === true ? (
            <p className={css.rowHint}>{t('optionalModelsUnavailable')}</p>
          ) : null}
          {signedIn && status.models !== undefined && status.models.length > 0 ? (
            <div className={css.group}>
              <h3 className={css.groupTitle}>{t('modelsHeading')}</h3>
              <div className={cx(css.card, css.listCard)}>
                {status.models.map(model => <ModelOfferRow key={model.id} model={model} t={t} />)}
              </div>
            </div>
          ) : null}
        </div>
      ) : null}

      {tab === 'stats' ? (
        <div role="tabpanel" id={`${tabBaseId}-panel-stats`} aria-labelledby={`${tabBaseId}-tab-stats`}>
          <CreditStatsPanel
            accounts={statsAccounts}
            onChanged={handleChanged}
            t={t as unknown as import('./CreditStatsPanel.tsx').CreditStatsPanelInjected['t']}
          />
        </div>
      ) : null}

      {tab === 'remaining' ? (
        <div role="tabpanel" id={`${tabBaseId}-panel-remaining`} aria-labelledby={`${tabBaseId}-tab-remaining`} className={css.panelStack}>
          <div className={css.group}>
            <h3 className={css.groupTitle}>{t('creditsHeading')}</h3>
            {signedIn && accounts.length > 1 ? (
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <AccountFilterMenu
                  accounts={remainingOptions}
                  accountFilter={effectiveRemainingAccount}
                  onAccountFilterChange={setRemainingAccount}
                  t={t as unknown as import('./CreditStatsPanel.tsx').CreditStatsPanelInjected['t']}
                  ariaLabel={t('creditsFilterAccount')}
                  allowAll={false}
                />
              </div>
            ) : null}
            <div className={cx(css.card, css.cardPadded)}>
              {signedIn ? null : <p className={css.rowHint}>{t('creditSignedOut')}</p>}
              {signedIn && remainingCredits !== undefined ? (
                <div className={css.stack}>
                  {remainingBars.map((account, index) => (
                      <CreditBar
                        key={`${account.packageName}-${String(index)}`}
                        label={account.packageName}
                        remain={account.remain}
                        size={account.size}
                        t={t}
                      />
                  ))}
                </div>
              ) : null}
              {signedIn && effectiveRemainingAccount !== null && remainingCredits === undefined ? (
                <p className={css.rowHint}>{t('creditLoading')}</p>
              ) : null}
              {signedIn && effectiveRemainingAccount !== null && remainingCredits !== undefined && remainingBars.length === 0
                ? <p className={css.rowHint}>{t('creditEmpty')}</p>
                : null}
            </div>
          </div>
        </div>
      ) : null}

      {tab === 'entries' ? (
        <div role="tabpanel" id={`${tabBaseId}-panel-entries`} aria-labelledby={`${tabBaseId}-tab-entries`}>
          <CodeBuddyEntriesTab t={t} />
        </div>
      ) : null}
    </div>
  )
}

/** Render CodeBuddy sign-in state and the tabbed panel as one expandable card. */
export function CodeBuddyPluginCard({ t }: CodeBuddyPluginCardProps) {
  if (t === undefined) throw new Error('CodeBuddy plugin card requires its translation function')
  const [open, setOpen] = useState(false)

  const title = t('title')

  return (
    <li className={open ? cx(css.cardShell, css.cardShellOpen) : cx(css.cardShell)}>
      <button
        type="button"
        className={css.header}
        aria-expanded={open}
        aria-label={`${t(open ? 'collapse' : 'expand')}: ${title}`}
        onClick={() => { setOpen(!open) }}
      >
        <span className={css.headText}>
          <span className={css.name}>{title}</span>
          <span className={css.description}>{t('intro')}</span>
        </span>
        <ChevronDown open={open} />
      </button>
      {open ? <div className={css.cardBody}><CodeBuddyConfigBody t={t} /></div> : null}
    </li>
  )
}
