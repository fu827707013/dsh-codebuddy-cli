/**
 * The composer credit line: one compact row mounted on
 * `conversation.composer.dock` — the same slot the host's session-stats strip
 * occupies, so the figure sits directly under the input box beside the token
 * statistics, styled to read as one family (tertiary 13px text, tabular
 * numbers, same variable palette).
 *
 * The row is present by default whatever the session has selected: it names the
 * current provider and model, and for a CodeBuddy selection prefixes the
 * remaining credit and appends the model's billing multiplier. Loading,
 * signed-out and error states each have their own wording rather than
 * collapsing the row, so the composer's layout never shifts.
 *
 * On a foreign provider the row carries no CodeBuddy figure — only the provider
 * and model name — and since it shares the dock's flex line with the host's
 * session-stats strip, that extra segment can push the host's rounds and token
 * figures into ellipsis on a narrow viewport (#6). Hiding it in that case is
 * therefore a setting (`showDockOnOtherProviders`, default on) rather than a
 * silent behaviour change: the operator decides between the extra context and
 * the reclaimed width.
 *
 * Clicking opens a small menu-surface panel (same surface vocabulary as the
 * composer's context-occupancy panel) with per-package progress rows, the
 * selected model's billing rate, and a manual refresh. The panel is
 * CodeBuddy-only — for another provider the row is plain text, because this
 * plugin has no billing figures to show for it.
 */

import { Fragment, useEffect, useRef, useState } from 'react'
import type { CSSProperties } from 'react'
import type { UseProjection } from '@deepseek-ai/dsh-api-session-controller/client'
import { CODEBUDDY_STATUS_PATH, CODEBUDDY_DOCK_SEGMENTS } from '../status-paths.ts'
import type { CodeBuddyWebStatus, CodeBuddyDockSegment as CodeBuddyDockSegmentName } from '../status-paths.ts'
import {
  buildDockLine,
  formatCreditTotal,
  isCodeBuddySelection,
} from './credit-line.ts'
import type {
  CodeBuddyDockLoad,
  CodeBuddyDockSegment as CodeBuddyDockRendered,
  CodeBuddyModelSelectionProjection,
} from './credit-line.ts'
import { DEFAULT_DOCK_SEGMENTS } from './credit-line.ts'
import type { CodeBuddyCreditKey } from './locales.ts'

/** Localized copy injected by the browser-plugin registration. */
export interface CodeBuddyCreditDockInjected {
  t: (key: CodeBuddyCreditKey, params?: Record<string, unknown>) => string
}

/** Component props: session standard kit + the injected copy. */
export type CodeBuddyCreditDockProps = {
  useProjection: UseProjection
  /**
   * Session snapshot selector from the standard kit. The dock only watches
   * `running` — typed narrowly here so the component stays testable without
   * the full SessionSnapshot import.
   */
  useSession: <S>(selector: (snapshot: { running: boolean }) => S) => S
} & Partial<CodeBuddyCreditDockInjected>

const REFRESH_INTERVAL_MS = 60_000

const rootStyle: CSSProperties = {
  position: 'relative',
  // Shrink-to-fit, not `width: 100%`.
  //
  // This root shares the `conversation.composer.dock` flex row with the host's
  // own conversation statistics. As a full-width block it consumed the whole
  // row no matter how little it had to say, so the statistics were pushed into
  // the same ellipsis whether one segment was enabled or three — turning
  // segments off reclaimed nothing. `fit-content` makes the element measure what
  // it actually renders, which is what hands the freed width back.
  //
  // `maxWidth` still caps it at the chat content width so a long credit line
  // cannot stretch the row; `margin: 0 auto` keeps it centred while narrower.
  display: 'block',
  width: 'fit-content',
  textAlign: 'center',
  maxWidth: 'var(--dsh-chat-content-width, 48rem)',
  margin: '0 auto',
  boxSizing: 'border-box',
  // Vertical metrics copy the host's composer pills (`StatsPills` and
  // `ContextMeter`, the session-stats strip this row shares the dock line
  // with): one 1px padding plus a 20px line box, so both read on one baseline
  // and stand 22px tall. The 12px type is the pills' `-1px` step as well — the
  // credit line is an annotation of the composer, not body copy.
  padding: '1px calc(var(--dsh-composer-side-clearance, 0px) + 8px)',
  fontSize: 'calc(var(--dsh-content-font-size-secondary, 13px) - 1px)',
  lineHeight: 'calc(20px + var(--dsh-content-font-delta-secondary, 0px))',
  color: 'var(--dsw-alias-label-tertiary)',
  whiteSpace: 'nowrap',
  // NO `overflow: hidden` here.
  //
  // It used to be, to clip the credit line to one line with an ellipsis. But
  // this same element is the containing block for the detail panel, which is
  // absolutely positioned ABOVE the row (`bottom: calc(100% + 8px)`). A clipping
  // ancestor removes an overflowing descendant entirely, so the panel was laid
  // out in full, found to be completely outside the clip box, and painted
  // nowhere — clicking the credit line appeared to do nothing.
  //
  // The single-line ellipsis now lives on `lineStyle`, applied to the text
  // itself. That is where the truncation belongs: the row still shows one
  // clipped line, and the panel is free to escape upward.
}
/**
 * One-line ellipsis for the credit text.
 *
 * Split out from {@link rootStyle} so the clipping applies to the text instead
 * of to the panel's containing block. `minWidth: 0` lets it shrink inside the
 * flex/block chain rather than forcing the row wider than its space.
 *
 * The pieces are flex items rather than one pre-joined string: the label word
 * ("Provider"/"Model") and the value after it get different colors, and only a
 * per-piece layout can express that.
 */
const lineStyle: CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: 4,
  minWidth: 0,
  overflow: 'hidden',
  whiteSpace: 'nowrap',
}
/**
 * The label word ahead of a provider or model value.
 *
 * Dimmer than the value: it is a caption ("Provider"), while the name after it
 * is the fact. `label-dimmed` is the host's weakest text token, one step below
 * the tertiary the rest of the line rests at.
 */
const dockLabelStyle: CSSProperties = {
  color: 'var(--dsw-alias-label-dimmed)',
  flex: 'none',
}
/** The provider/model name itself: brighter than the line's resting tertiary. */
const dockValueStyle: CSSProperties = {
  color: 'var(--dsw-alias-label-secondary)',
  minWidth: 0,
  overflow: 'hidden',
  textOverflow: 'ellipsis',
}
/** The `·` between pieces: the line's resting tertiary, kept out of the gap. */
const dockSeparatorStyle: CSSProperties = {
  color: 'var(--dsw-alias-label-tertiary)',
  flex: 'none',
}

/**
 * Split a rendered segment into its caption and value.
 *
 * The localized copy is `Provider {provider}` / `Model {model}` in every
 * locale, so the value is located by the param that produced it rather than by
 * slicing a fixed offset. Anything without such a param (credit figures, the
 * multiplier, loading copy) renders as one plain piece.
 */
function dockParts(
  segment: CodeBuddyDockRendered,
  t: CodeBuddyCreditDockInjected['t'],
): { label: string | null; value: string } {
  if (segment.kind === 'text') return { label: null, value: segment.text }
  const copy = t(segment.key, segment.params)
  const value = segment.params?.provider ?? segment.params?.model
  if (typeof value !== 'string' || value.length === 0) return { label: null, value: copy }
  const index = copy.indexOf(value)
  if (index <= 0) return { label: null, value: copy }
  return { label: copy.slice(0, index).trimEnd(), value: copy.slice(index) }
}

/** Renders the dock line as colored pieces on one baseline. */
function DockLineText({ segments, t }: {
  segments: readonly CodeBuddyDockRendered[]
  t: CodeBuddyCreditDockInjected['t']
}): React.ReactNode {
  return (
    <span style={lineStyle}>
      {segments.map((segment, index) => {
        const parts = dockParts(segment, t)
        return (
          <Fragment key={index}>
            {index === 0 ? null : <span style={dockSeparatorStyle}>·</span>}
            {parts.label === null
              ? <span style={dockValueStyle}>{parts.value}</span>
              : (
                  <>
                    <span style={dockLabelStyle}>{parts.label}</span>
                    <span style={dockValueStyle}>{parts.value}</span>
                  </>
                )}
          </Fragment>
        )
      })}
    </span>
  )
}
const triggerStyle: CSSProperties = {
  all: 'unset',
  cursor: 'pointer',
  font: 'inherit',
  color: 'inherit',
}
const panelStyle: CSSProperties = {
  position: 'absolute',
  bottom: 'calc(100% + 8px)',
  left: '50%',
  transform: 'translateX(-50%)',
  zIndex: 100,
  boxSizing: 'border-box',
  width: 264,
  padding: 12,
  borderRadius: 12,
  background: 'var(--dsw-specific-menu, var(--dsw-alias-bg-layer-1, #fff))',
  boxShadow: 'var(--dsw-elevation-prominent, 0 8px 24px rgba(0, 0, 0, 0.16)), 0 0 0 1px var(--dsw-alias-border-l1, rgba(0,0,0,0.06))',
  fontSize: 12,
  lineHeight: '20px',
  color: 'var(--dsw-alias-label-secondary)',
  textAlign: 'left',
  whiteSpace: 'normal',
  cursor: 'default',
}
const panelHeadingStyle: CSSProperties = {
  margin: 0,
  display: 'flex',
  alignItems: 'baseline',
  justifyContent: 'space-between',
  gap: 6,
  fontSize: 12,
  color: 'var(--dsw-alias-label-primary)',
  fontWeight: 500,
}
const panelBigStyle: CSSProperties = {
  fontSize: 20,
  lineHeight: '26px',
  fontWeight: 600,
  fontVariantNumeric: 'tabular-nums',
  color: 'var(--dsw-alias-label-primary)',
}
const modelRowStyle: CSSProperties = {
  display: 'flex',
  justifyContent: 'space-between',
  gap: 12,
  marginTop: 2,
  color: 'var(--dsw-alias-label-secondary)',
}
const rowStyle: CSSProperties = {
  marginTop: 8,
  display: 'flex',
  flexDirection: 'column',
  gap: 8,
  // Accounts can be numerous (the upstream reports every promo package); a
  // scrollable body keeps the panel at the context panel's visual scale.
  maxHeight: 180,
  overflowY: 'auto',
}
const rowHeadStyle: CSSProperties = {
  display: 'flex',
  justifyContent: 'space-between',
  gap: 12,
}
const trackStyle: CSSProperties = {
  height: 4,
  borderRadius: 999,
  background: 'var(--dsw-alias-interactive-bg-hover, rgba(0, 0, 0, 0.08))',
  overflow: 'hidden',
}
const emptyNoteStyle: CSSProperties = {
  margin: '8px 0 0',
  color: 'var(--dsw-alias-label-tertiary)',
}
const errorStyle: CSSProperties = {
  ...emptyNoteStyle,
  color: 'var(--dsw-alias-state-error-primary, #d92d20)',
}
const footerStyle: CSSProperties = {
  margin: '10px 0 0',
  display: 'flex',
  justifyContent: 'flex-end',
}
const linkStyle: CSSProperties = {
  all: 'unset',
  cursor: 'pointer',
  color: 'var(--dsw-alias-brand-primary, #1677ff)',
  fontSize: 12,
}

/** Status read states (see `CodeBuddyDockLoad`). */
type Load = CodeBuddyDockLoad

/** Compact per-package progress row. */
function PackageRow({ account, t }: {
  account: { packageName: string; remain: number; size: number }
  t: CodeBuddyCreditDockInjected['t']
}): React.ReactNode {
  const percent = account.size > 0 ? Math.max(0, Math.min(100, (account.remain / account.size) * 100)) : null
  return (
    <div>
      <div style={rowHeadStyle}>
        <span>{account.packageName}</span>
        <span style={{ fontVariantNumeric: 'tabular-nums' }}>
          {t('creditPackageRemain', {
            remain: new Intl.NumberFormat(undefined).format(account.remain),
            ...account.size > 0 ? { size: new Intl.NumberFormat(undefined).format(account.size) } : {},
          })}
        </span>
      </div>
      {percent === null ? null : (
        <div style={{ ...trackStyle, marginTop: 4 }} role="progressbar" aria-label={account.packageName}
          aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}>
          <div style={{ width: `${percent}%`, height: '100%', background: 'var(--dsw-alias-brand-primary, #1677ff)' }} />
        </div>
      )}
    </div>
  )
}

/**
 * The composer dock entry: reads the session's `modelSelection` projection and
 * hands the current provider verdict to the always-mounted {@link CreditDockBody}.
 *
 * There is deliberately no provider gate at this level: the body keeps its hooks
 * mounted across provider switches so `codeBuddy` can flip without changing the
 * hook order. The body switches its own behaviour on that flag — outside this
 * plugin's provider it starts no status request, keeps no interval and closes
 * the panel, leaving only the setting-controlled visibility of the row itself.
 */
export function CodeBuddyCreditDock({ useProjection, useSession, t }: CodeBuddyCreditDockProps) {
  if (t === undefined) throw new Error('CodeBuddy credit dock requires its translation function')
  const selection = useProjection('modelSelection') as CodeBuddyModelSelectionProjection | undefined
  return (
    <CreditDockBody
      selection={selection}
      codeBuddy={isCodeBuddySelection(selection)}
      useSession={useSession}
      t={t}
    />
  )
}

/**
 * The dock's stateful half: always mounted, so the composer keeps exactly one
 * row no matter which provider the session is on.
 */
function CreditDockBody({ selection, codeBuddy, useSession, t }: {
  selection: CodeBuddyModelSelectionProjection | undefined
  /** Whether the current selection is served by this plugin's provider. */
  codeBuddy: boolean
  useSession: CodeBuddyCreditDockProps['useSession']
  t: CodeBuddyCreditDockInjected['t']
}): React.ReactNode {
  const running = useSession(snapshot => snapshot.running)
  const [load, setLoad] = useState<Load>({ phase: 'idle' })
  const [open, setOpen] = useState(false)
  const mounted = useRef(true)
  const rootRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    mounted.current = true
    return () => { mounted.current = false }
  }, [])

  // Independent of the credit read: the visibility preference applies on every
  // provider, while the credit query below only runs on CodeBuddy models. Read
  // once on mount — the switch lives in the settings card, which writes through
  // the host and re-renders this dock on the next snapshot.
  // Defaults to visible: an untouched install keeps showing the row, and a
  // failed read must never make it disappear.
  const [showOnOtherProviders, setShowOnOtherProviders] = useState(true)
  // Same mount-time read, same failure policy: an unreadable document keeps the
  // schema default (credit + provider) rather than blanking the row.
  const [dockSegments, setDockSegments] = useState<readonly CodeBuddyDockSegmentName[]>(DEFAULT_DOCK_SEGMENTS)
  useEffect(() => {
    let live = true
    const read = async (): Promise<void> => {
      try {
        const response = await fetch(CODEBUDDY_STATUS_PATH, {
          headers: { accept: 'application/json' },
          credentials: 'same-origin',
        })
        if (!response.ok) return
        const value: unknown = await response.json()
        const flag = (value as { showDockOnOtherProviders?: unknown } | null)?.showDockOnOtherProviders
        if (live && typeof flag === 'boolean') setShowOnOtherProviders(flag)
        const segments = (value as { dockSegments?: unknown } | null)?.dockSegments
        if (live && Array.isArray(segments)) {
          const known = segments.filter(
            (item): item is CodeBuddyDockSegmentName =>
              typeof item === 'string' && (CODEBUDDY_DOCK_SEGMENTS as readonly string[]).includes(item),
          )
          // A stored empty array is a real choice ("show nothing"); an array of
          // only unknown names is drift, so it keeps the default instead.
          if (known.length === segments.length) setDockSegments(known)
        }
      } catch {
        // Keep the default (row visible); a failed read must not hide the row.
      }
    }
    void read()
    return () => { live = false }
  }, [])

  const refresh = async (): Promise<void> => {
    try {
      const response = await fetch(CODEBUDDY_STATUS_PATH, {
        headers: { accept: 'application/json' },
        credentials: 'same-origin',
      })
      const value: unknown = await response.json().catch(() => undefined)
      if (!response.ok) throw new Error(`HTTP ${response.status}`)
      if (mounted.current) setLoad({ phase: 'ok', value: value as CodeBuddyWebStatus })
    } catch (error: unknown) {
      if (mounted.current) {
        setLoad({ phase: 'error', message: error instanceof Error ? error.message : t('requestFailed') })
      }
    }
  }

  // Credit is a CodeBuddy figure, so the status route is only asked while a
  // CodeBuddy model is selected. Switching away tears the interval down, drops
  // the now-meaningless answer back to `idle` and closes the details panel —
  // the row itself stays, showing the new provider and model.
  useEffect(() => {
    if (!codeBuddy) {
      setLoad({ phase: 'idle' })
      setOpen(false)
      return
    }
    setLoad({ phase: 'loading' })
    void refresh()
    const timer = window.setInterval(() => { void refresh() }, REFRESH_INTERVAL_MS)
    return () => { window.clearInterval(timer) }
  }, [codeBuddy])

  // Credit is billed server-side when a model request completes, so the
  // moment a turn settles (running → idle) is exactly when the upstream
  // figure moves. Refresh immediately instead of waiting out the polling
  // interval; a short delay lets the provider finish its own accounting.
  const wasRunning = useRef(false)
  useEffect(() => {
    if (codeBuddy && wasRunning.current && !running) {
      const timer = window.setTimeout(() => { void refresh() }, 2_000)
      wasRunning.current = running
      return () => { window.clearTimeout(timer) }
    }
    wasRunning.current = running
  }, [running, codeBuddy])

  // Outside click / Escape close while the panel is up (ContextMeter's pattern).
  useEffect(() => {
    if (!open) return
    const onPointerDown = (event: PointerEvent): void => {
      if (event.target instanceof Node && rootRef.current?.contains(event.target) === true) return
      setOpen(false)
    }
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  // The row is CodeBuddy-only in substance: with another provider selected it
  // carries no credit figure and no multiplier, just the provider and model
  // name. It still occupies a share of the dock — the flex line it shares with
  // the host's session-stats strip — so on a narrow viewport it can push the
  // host's rounds and token figures into ellipsis. Whether it stays in that
  // case is the operator's call (#6 asked for a switch rather than a silent
  // behaviour change), so it is read from the settings document; the default is
  // to keep the row, which is what an untouched install has always done. Every
  // hook above has already run, so returning here keeps the hook order stable.
  // An empty selection means the operator wants no line at all, whichever
  // provider is active; the old "always show on other providers" switch is gone.
  const configured = dockSegments ?? DEFAULT_DOCK_SEGMENTS
  if (configured.length === 0) return null
  if (!codeBuddy && !showOnOtherProviders) return null

  const line = buildDockLine(selection, load, configured)
  const status = load.phase === 'ok' && load.value.status === 'signed-in' ? load.value : undefined
  const credits = line.credits
  // The panel only carries CodeBuddy billing detail, so it stays unreachable
  // (plain text, no dialog affordance) whenever there is none to show.
  const panelAvailable = credits !== null

  if (!panelAvailable) {
    return <div ref={rootRef} style={rootStyle}><DockLineText segments={line.segments} t={t} /></div>
  }

  return (
    <div ref={rootRef} style={rootStyle}>
      <button type="button" style={triggerStyle} aria-haspopup="dialog" aria-expanded={open}
        aria-label={t('creditPanelAria')} onClick={() => { setOpen(!open) }}>
        <DockLineText segments={line.segments} t={t} />
      </button>
      {open
        ? (
            <div style={panelStyle} role="dialog" aria-label={t('creditPanelAria')}>
              <div style={panelHeadingStyle}>
                <span>{t('creditsHeading')}</span>
                <span style={panelBigStyle}>{formatCreditTotal(credits.total)}</span>
              </div>
              {line.rate === null ? null : (
                <div style={modelRowStyle}>
                  <span>{line.rate.name ?? t('creditModelFallback')}</span>
                  <span style={{ fontVariantNumeric: 'tabular-nums' }}>{t('creditRate', { rate: line.rate.rate })}</span>
                </div>
              )}
              {credits.rows.length > 0
                ? (
                    <div style={rowStyle}>
                      {status?.credits?.accounts
                        .filter(account => account.remain > 0)
                        .map((account, index) => (
                          <PackageRow
                            key={`${account.packageName}-${String(index)}`}
                            account={account}
                            t={t}
                          />
                        ))}
                    </div>
                  )
                : <p style={emptyNoteStyle}>{t('creditEmpty')}</p>}
              {status?.creditsError === undefined ? null : <p style={errorStyle}>{t('creditsError', { message: status.creditsError })}</p>}
              <div style={footerStyle}>
                <button type="button" style={linkStyle} onClick={() => { void refresh() }}>{t('refresh')}</button>
              </div>
            </div>
          )
        : null}
    </div>
  )
}
