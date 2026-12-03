/** CodeBuddy status card: the body shared by the Plugins page and the Settings tab. */

import { useCallback, useEffect, useRef, useState } from 'react'
// The icon exports are `…OutlineRegular` (1px stroke) / `…OutlineMedium` (1.3px
// stroke); the retired `…Outline14` size-suffixed name yields `undefined`, which
// React rejects as an invalid element type (error #130) and the whole card
// renders as an empty tab. `Regular` is the 14px-weight default the host's own
// plugins use.
import { IconChevronDownOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives'
import { OverlayScroll } from './OverlayScroll.tsx'
import type { PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots'
import type {} from '@deepseek-ai/dsh-client-ui-settings-plugins/client'
import {
  CODEBUDDY_AUTO_CHECK_IN_PATH,
  CODEBUDDY_CHECKIN_PATH,
  CODEBUDDY_CONTEXT_WINDOW_PATH,
  CODEBUDDY_DOCK_PREFERENCE_PATH,
  CODEBUDDY_DOCK_SEGMENTS,
  CODEBUDDY_MODELS_PATH,
  CODEBUDDY_STATUS_PATH,
} from '../status-paths.ts'
import type {
  CodeBuddyAutoCheckIn,
  CodeBuddyCheckInOutcome,
  CodeBuddyDockSegment,
  CodeBuddyWebAccount,
  CodeBuddyWebContextWindows,
  CodeBuddyWebModelBadge,
  CodeBuddyWebModelChoice,
  CodeBuddyWebModelSelection,
  CodeBuddyWebStatus,
} from '../status-paths.ts'
import type { CodeBuddySettingsKey } from './locales.ts'
import { DEFAULT_DOCK_SEGMENTS } from './credit-line.ts'
import css from './CodeBuddyPluginCard.module.css'
import { AccountCards } from './AccountCard.tsx'
import { CodeBuddyEntriesTab } from './CodeBuddyEntriesTab.tsx'
import { CreditStatsPanel, prefetchCreditStats } from './CreditStatsPanel.tsx'

/** Localized copy injected by the browser-plugin registration. */
export interface CodeBuddyPluginCardInjected {
  t: (key: CodeBuddySettingsKey, params?: Record<string, unknown>) => string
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

/**
 * Compact token count for the context-length row ("1M", "200K", "168K").
 *
 * The exact number stays reachable through the input's `title`, so this is a
 * glanceable label rather than a rounded replacement of the value.
 */
function tokenLabel(value: number): string {
  const millions = value / 1_000_000
  if (millions >= 1) return `${Number.isInteger(millions) ? String(millions) : millions.toFixed(1)}M`
  const thousands = value / 1_000
  if (thousands >= 1) return `${Number.isInteger(thousands) ? String(thousands) : thousands.toFixed(1)}K`
  return String(value)
}

/**
 * The accounts panel's floating "check in all" button.
 *
 * CodeBuddy grants one daily check-in per account, and each account card already
 * carries its own button for the same action. This is the batch form: it walks
 * every account that has not checked in today, posts the plugin's check-in route
 * for each (a targeted body, so one account never stands in for another), and
 * reports a compact tally. It sticks to the panel's bottom-right corner so the
 * action stays reachable while the account list scrolls beneath it.
 */
function CheckInAllFab({ accounts, onChanged, t }: {
  accounts: readonly CodeBuddyWebAccount[]
  onChanged: () => void
  t: CodeBuddyPluginCardInjected['t']
}): React.ReactNode {
  const [running, setRunning] = useState(false)
  const [note, setNote] = useState<string | undefined>(undefined)
  const mounted = useRef(true)
  useEffect(() => {
    mounted.current = true
    return () => { mounted.current = false }
  }, [])

  if (accounts.length === 0) return null
  const pending = accounts.filter(account => account.checkedInToday !== true)

  const run = async (): Promise<void> => {
    if (running || pending.length === 0) return
    setRunning(true)
    setNote(undefined)
    let ok = 0
    let already = 0
    let failed = 0
    // Sequential on purpose: the route records each account's result in the store
    // it shares with the per-account button, so a burst of parallel writes buys
    // nothing and only makes a partial failure harder to report honestly.
    for (const account of pending) {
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
      setRunning(false)
      setNote(t('checkInAllSummary', {
        ok: String(ok),
        already: String(already),
        failed: String(failed),
      }))
    }
    onChanged()
  }

  const label = running
    ? t('checkingIn')
    : pending.length === 0 ? t('checkInAllDone') : t('checkInAll')
  return (
    <>
      {note === undefined ? null : <span className={css.fabNote}>{note}</span>}
      <button
        type="button"
        className={css.fab}
        disabled={running || pending.length === 0}
        onClick={() => { void run() }}
        aria-label={label}
        title={label}
      >
        <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true" focusable="false">
          <path d="M3 8.5 6 11.5 13 4.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        <span>{label}</span>
      </button>
    </>
  )
}


/**
 * One model's context cap, rendered inside its tile.
 *
 * The upstream length is the ceiling and stays read-only: CodeBuddy rejects a
 * request larger than what it declares, so advertising more would only make the
 * harness size prompts for a window the route cannot serve. A smaller stored
 * value narrows only the harness's own compaction threshold — the request still
 * travels to the upstream as-is.
 *
 * Each field owns its own draft so the card's one-minute status poll cannot
 * overwrite a half-typed number, and a landed write clears the draft so the
 * polled document becomes the source again.
 */
function ContextLengthField({ model, contextWindows, writable, fixed, onSaved, t }: {
  model: string
  contextWindows: CodeBuddyWebContextWindows
  /** Whether the Host can persist a write; false renders the input disabled. */
  writable: boolean
  /** Config-fixed override, when the plugin config owns this model's length. */
  fixed?: number | undefined
  /** Ask the card to re-read the status document after a landed write. */
  onSaved?: (() => void) | undefined
  t: CodeBuddyPluginCardInjected['t']
}): React.ReactNode {
  const upstream = contextWindows.upstream[model]
  const limit = contextWindows.limits[model]
  const overridden = fixed !== undefined
  const [draft, setDraft] = useState<string | undefined>(undefined)
  const [busy, setBusy] = useState(false)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState<string | undefined>(undefined)

  if (upstream === undefined) return null
  const value = overridden ? String(fixed) : draft ?? (limit === undefined ? '' : String(limit))
  const disabled = overridden || !writable || busy

  const save = async (raw: string): Promise<void> => {
    // A config-fixed value is owned by the settings document; the card cannot
    // write it and the input is disabled, so a stray blur is a no-op.
    if (overridden) return
    const trimmed = raw.trim()
    const target = trimmed === '' ? null : Number(trimmed)
    if (target !== null && (!Number.isSafeInteger(target) || target <= 0 || target >= upstream)) {
      setError(t('contextWindowInvalid', { value: tokenLabel(upstream) }))
      return
    }
    setBusy(true)
    setError(undefined)
    setSaved(false)
    try {
      const response = await fetch(CODEBUDDY_CONTEXT_WINDOW_PATH, {
        method: 'POST',
        headers: { 'content-type': 'application/json', accept: 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ model, contextWindow: target }),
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
      onSaved?.()
    } catch (cause: unknown) {
      setError(cause instanceof Error ? cause.message : t('requestFailed'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <span className={css.contextField}>
      <span className={css.contextFieldLabel}>{t('contextWindowFieldLabel')}</span>
      <input
        type="number"
        className={cx(css.contextInput, css.contextInputTile)}
        inputMode="numeric"
        min={1}
        max={upstream - 1}
        step={1}
        placeholder={tokenLabel(upstream)}
        title={value === '' ? t('contextWindowUpstream', { value: formatNumber(upstream) }) : formatNumber(Number(value))}
        value={value}
        disabled={disabled}
        onChange={event => {
          setSaved(false)
          setError(undefined)
          setDraft(event.target.value)
        }}
        onBlur={() => {
          // Leaving the tile with the stored value still in place is not an edit;
          // only a touched draft triggers a write.
          if (draft === undefined) return
          void save(value)
        }}
        onKeyDown={event => {
          if (event.key !== 'Enter') return
          event.preventDefault()
          if (draft === undefined) return
          void save(value)
        }}
      />
      {saved ? <span className={css.contextFieldSaved}>{t('contextWindowSaved')}</span> : null}
      {overridden ? <span className={css.contextFieldFixed}>{t('contextWindowFromConfig')}</span> : null}
      {error === undefined ? null : (
        <span className={css.contextFieldError} title={error} role="alert">!</span>
      )}
      {limit === undefined || overridden ? null : (
        <button
          type="button"
          className={css.contextReset}
          disabled={disabled}
          title={t('contextWindowReset')}
          aria-label={t('contextWindowReset')}
          onClick={() => { void save('') }}
        >
          ↺
        </button>
      )}
    </span>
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
function ModelSelection({ selection, contextWindows, onSaved, t }: {
  selection: CodeBuddyWebModelSelection
  /** Per-model context caps, drawn inside each tile when the Host serves them. */
  contextWindows?: CodeBuddyWebContextWindows | undefined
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
  const queue = useRef<Promise<void>>(Promise.resolve())

  /**
   * Write the given selection and let the Host answer re-seed the draft. Every
   * toggle is a write: the picker is a saved preference, not a form, so a Save
   * button would only add a step users forget to take.
   */
  const commit = (next: readonly string[]): void => {
    setDraft(next)
    setSaved(false)
    setError(undefined)
    if (!selection.writable) return
    const wire: readonly string[] = next.length === all ? [] : next
    // Clicks can land faster than the Host answers; chain the writes so the
    // last one wins instead of two answers overwriting each other.
    queue.current = queue.current.then(async (): Promise<void> => {
      setSaving(true)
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
    })
  }

  const toggle = (id: string): void => {
    commit(draft.includes(id) ? draft.filter(entry => entry !== id) : [...draft, id])
  }

  const disabled = !selection.writable || saving
  return (
    <div className={css.settingsSection}>
      {selection.staleModels === undefined || selection.staleModels.length === 0 ? null : (
        <p className={cx(css.bodyText, css.staleNote)} style={{ margin: 0 }}>
          {t('optionalModelsStale', { count: selection.staleModels.length, ids: selection.staleModels.join(', ') })}
          {selection.restricted ? null : ` ${t('optionalModelsStaleAll')}`}
        </p>
      )}
      <div className={css.modelGrid}>
        {selection.choices.map(choice => (
          <div
            key={choice.id}
            className={disabled ? cx(css.choiceRow, css.choiceRowDisabled) : cx(css.choiceRow)}
          >
            <label className={css.choiceHead} htmlFor={`codebuddy-model-${choice.id}`}>
              <input
                id={`codebuddy-model-${choice.id}`}
                type="checkbox"
                className={css.choiceBox}
                checked={checked.has(choice.id)}
                disabled={disabled}
                onChange={() => { toggle(choice.id) }}
              />
              <span className={css.choiceName}>{choice.name}</span>
            </label>
            <span className={css.choiceMeta}>
              {choice.badges?.map(badge => (
                <span key={badge} className={css.badge}>{modelBadgeLabel(badge, t)}</span>
              ))}
              {choice.credits === undefined ? null : <span>{choice.credits}</span>}
            </span>
            {contextWindows === undefined ? null : (
              <ContextLengthField
                model={choice.id}
                contextWindows={contextWindows}
                writable={selection.writable}
                fixed={contextWindows.overrides?.[choice.id]}
                onSaved={onSaved}
                t={t}
              />
            )}
          </div>
        ))}
      </div>
      <div className={css.choiceActions}>
        {saved ? <span className={css.choiceSaved}>{t('optionalModelsSaved')}</span> : null}
        <button
          type="button"
          className={css.fabAction}
          disabled={disabled || draft.length === all}
          onClick={() => {
            commit(selection.choices.map(choice => choice.id))
          }}
        >
          {t('optionalModelsSelectAll')}
        </button>
        <button
          type="button"
          className={css.fabAction}
          disabled={disabled || draft.length === 0}
          onClick={() => {
            commit([])
          }}
        >
          {t('optionalModelsClear')}
        </button>
      </div>
      {!selection.writable ? <p className={css.bodyText}>{t('optionalModelsReadOnly')}</p> : null}
      {error === undefined ? null : <p className={css.bodyError}>{t('optionalModelsSaveFailed', { message: error })}</p>}
    </div>
  )
}

/** The horizontal tab names rendered in the card body. */
type CardTab = 'accounts' | 'models' | 'stats' | 'entries'

/**
 * The daily auto-check-in setting.
 *
 * A plain preference read, so it renders signed out too: the schedule belongs
 * to the host, and the host keeps running it whether or not the card is open.
 * The toggle and the time are two separate writes — flipping the switch must
 * not reset a time the operator picked, and editing the time must not turn the
 * schedule on by itself.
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
  // A controlled time field cannot hold a partial value, so the draft is only
  // used to stage a complete `HH:mm` before the write.
  const [draft, setDraft] = useState<string | undefined>(undefined)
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
    <div className={css.settingsSection}>
      <h3 className={css.sectionTitle}>{t('autoCheckInHeading')}</h3>
      <div className={css.autoCheckInRow}>
        <label className={css.autoCheckInToggle}>
          <input
            type="checkbox"
            className={css.autoCheckInCheckbox}
            checked={enabled}
            disabled={disabled}
            onChange={event => { void save({ enabled: event.currentTarget.checked }) }}
          />
          <span>{t('autoCheckInLabel')}</span>
        </label>
        <label className={css.autoCheckInToggle}>
          <span>{t('autoCheckInTimeLabel')}</span>
          <input
            type="time"
            className={css.autoCheckInTime}
            value={time}
            disabled={disabled || !enabled}
            onChange={event => {
              const next = event.currentTarget.value
              setSaved(false)
              setError(undefined)
              setDraft(next === storedTime ? undefined : next)
              if (next === '' || !/^([01]\d|2[0-3]):[0-5]\d$/u.test(next) || next === storedTime) return
              void save({ time: next })
            }}
            onBlur={() => {
              // A time that never reached its final form snaps back to the stored
              // value rather than leaving a half-typed draft on screen.
              if (draft === undefined) return
              if (!/^([01]\d|2[0-3]):[0-5]\d$/u.test(draft)) setDraft(undefined)
            }}
          />
        </label>
      </div>
      <p className={css.autoCheckInHint}>{t('autoCheckInHint')}</p>
      {saved ? <span className={css.autoCheckInSaved}>{t('autoCheckInSaved')}</span> : null}
      {!writable ? <span className={css.autoCheckInHint}>{t('autoCheckInReadOnly')}</span> : null}
      {error === undefined ? null : <p className={css.bodyError}>{t('autoCheckInFailed', { message: error })}</p>}
    </div>
  )
}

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
    <div className={css.settingsSection}>
      <h3 className={css.sectionTitle}>{t('dockPreferenceHeading')}</h3>
      <label style={{ display: 'flex', alignItems: 'flex-start', gap: 8, cursor: writable ? 'pointer' : 'default' }}>
        <input
          type="checkbox"
          checked={checked}
          disabled={!writable || saving}
          onChange={(event) => { void saveVisibility(event.target.checked) }}
          style={{ marginTop: 2 }}
        />
        <span>
          {t('dockPreferenceLabel')}
          {saving ? <span className={css.bodyText}> {t('dockPreferenceSaving')}</span> : null}
          {saved && !saving ? <span className={css.bodyText}> {t('dockPreferenceSaved')}</span> : null}
        </span>
      </label>
      <div className={css.dockSegmentGrid}>
        {CODEBUDDY_DOCK_SEGMENTS.map(segment => (
          <label
            key={segment}
            style={{ display: 'flex', alignItems: 'flex-start', gap: 8, cursor: writable ? 'pointer' : 'default' }}
          >
            <input
              type="checkbox"
              checked={chosen.includes(segment)}
              disabled={!writable || saving}
              onChange={(event) => { void toggleSegment(segment, event.target.checked) }}
              style={{ marginTop: 2 }}
            />
            <span>{t(segmentLabel[segment])}</span>
          </label>
        ))}
      </div>
      {writable ? null : <p className={css.bodyText}>{t('dockPreferenceReadOnly')}</p>}
      {error === undefined ? null : <p className={css.bodyError}>{t('dockPreferenceSaveFailed', { message: error })}</p>}
    </div>
  )
}
/** Render CodeBuddy sign-in state and the tabbed panel as one expandable card. */
/**
 * Last status document read in this host process. Reopening the settings card
 * seeds from it so the accounts tab does not flash "signed out" while the
 * fresh read is in flight; the read still runs and replaces it.
 */
let cachedStatus: CodeBuddyWebStatus | undefined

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
  const [status, setStatus] = useState<CodeBuddyWebStatus>(cachedStatus ?? { status: 'signed-out' })
  const [busy, setBusy] = useState(false)
  const mounted = useRef(true)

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
      if (mounted.current && signal?.aborted !== true) {
        cachedStatus = value as CodeBuddyWebStatus
        if ((cachedStatus as CodeBuddyWebStatus).status === 'signed-in') prefetchCreditStats()
        setStatus(cachedStatus)
      }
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

  const tabs: { key: CardTab; label: string }[] = [
    { key: 'accounts', label: t('tabAccounts') },
    { key: 'models', label: t('tabModels') },
    { key: 'stats', label: t('tabCreditStats') },
    // The entry switches live here, as one more tab of the same strip, rather
    // than in a second tab bar above it: one strip is what every other surface
    // in this card uses, and a stacked pair read as two levels of navigation
    // when there is really one.
    { key: 'entries', label: t('tabEntries') },
  ]

  return (
    <div className={css.body}>
            <div className={css.bodyBlock}>
              {/* The status row and the tab strip are one sticky head: switching
                  tabs replaces the panel below, never the chrome above it, and
                  the refresh button keeps its right-hand seat while the panel
                  scrolls under the bar. */}
              <div className={css.stickyHead}>
              <div className={css.bodyRow}>
                <span className={css.statusLine} role="status">
                  <span aria-hidden="true" className={cx(css.statusDot,
                    status.status === 'signed-in' ? css.statusDotSignedIn
                      : status.status === 'error' ? css.statusDotError
                        : css.statusDotSignedOut)} />
                  <span>
                    {signedIn
                      ? (status.nickname === undefined ? t('signedInAs', { nickname: '' }).replace(/[:：]\s*$/, '') : t('signedInAs', { nickname: status.nickname }))
                      : status.status === 'error'
                        ? t('requestFailed')
                        : t('signedOut')}
                  </span>
                </span>
                <span className={css.bodyActions}>
                  <button type="button" className={css.refresh} disabled={busy} onClick={() => { void manualRefresh() }}>
                    {busy ? t('refreshing') : t('refresh')}
                  </button>
                </span>
              </div>
              {signedIn && status.expiresAt !== undefined
                ? <p className={css.bodyText}>
                    {t('accessTokenExpires', { time: new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(status.expiresAt)) })}
                  </p>
                : null}

              {/* Horizontal tab bar */}
              <div className={css.tabBar} role="tablist" aria-label={t('accountPanelHeading')}>
                {tabs.map(item => (
                  <button
                    key={item.key}
                    type="button"
                    role="tab"
                    aria-selected={tab === item.key}
                    className={cx(css.tab, tab === item.key ? css.tabActive : undefined)}
                    onClick={() => { setTab(item.key) }}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
              </div>

              {/* The head above is chrome; only this box scrolls, so the tab strip
                  cannot move by a pixel while its panel is being read. */}
              <OverlayScroll className={css.panels}>
              {tab === 'accounts' ? (
                <div role="tabpanel">
                  <AccountCards
                    accounts={accounts}
                    onChanged={handleChanged}
                    t={t as unknown as import('./AccountCard.tsx').AccountCardInjected['t']}
                    footer={<CheckInAllFab accounts={accounts} onChanged={handleChanged} t={t} />}
                  />
                </div>
              ) : null}

              {tab === 'models' ? (
                <div role="tabpanel" className={css.settingsStack}>
                  {signedIn && status.selection !== undefined ? (
                    <ModelSelection
                      selection={status.selection}
                      contextWindows={status.contextWindows}
                      onSaved={() => { void refresh() }}
                      t={t}
                    />
                  ) : null}
                  {signedIn && status.selection === undefined ? (
                    <p className={css.sectionCaption}>{t('optionalModelsUnavailable')}</p>
                  ) : null}
                </div>
              ) : null}

              {tab === 'stats' ? (
                <div role="tabpanel">
                  <CreditStatsPanel
                    accounts={accounts}
                    onChanged={handleChanged}
                    t={t as unknown as import('./CreditStatsPanel.tsx').CreditStatsPanelInjected['t']}
                  />
                </div>
              ) : null}

              {tab === 'entries' ? (
                <div role="tabpanel" className={css.settingsStack}>
                  {/*
                    Display and entry switches share one tab: neither of them
                    chooses a model, so neither belongs under "Available models".
                    The dock preference leads because it controls the row that is
                    visible before anyone signs in.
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
                  <AutoCheckInSetting
                    value={status.status === 'error' ? undefined : status.autoCheckIn}
                    writable={status.status !== 'error' && status.autoCheckInWritable === true}
                    onSaved={() => { void refresh() }}
                    t={t}
                  />
                  <CodeBuddyEntriesTab t={t} />
                </div>
              ) : null}
              </OverlayScroll>
            </div>
          </div>
  )
}

/** Render CodeBuddy sign-in state and the tabbed panel as one expandable card. */
export function CodeBuddyPluginCard({ t }: CodeBuddyPluginCardProps) {
  if (t === undefined) throw new Error('CodeBuddy plugin card requires its translation function')
  const [open, setOpen] = useState(false)

  const title = t('title')

  return (
    <li className={open ? cx(css.card, css.cardOpen) : cx(css.card)}>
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
        <IconChevronDownOutlineRegular className={open ? cx(css.chevron, css.chevronOpen) : cx(css.chevron)} />
      </button>
      {open ? <CodeBuddyConfigBody t={t} /> : null}
    </li>
  )
}
