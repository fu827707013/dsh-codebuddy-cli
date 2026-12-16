/**
 * Local UI primitives for the plugin's browser surface.
 *
 * The host ships equivalent controls in `@deepseek-ai/dsh-client-ui-primitives`,
 * but a plugin that imports that package takes a runtime dependency on a
 * Harness Client bundle. These are small, dependency-free copies of the host's
 * own markup and theme tokens, so the plugin stays styled like the host without
 * linking another Client package.
 *
 * @module dsh-codebuddy-cli/client/ui
 */

import css from './CodeBuddyPluginCard.module.css'

/** The toggle switch, mirroring the host `Switch` (36×20 track, 16px thumb). */
export function Switch({ checked, onChange, label, disabled = false, title }: {
  checked: boolean
  onChange: (next: boolean) => void
  /** Localized accessible name; required so a switch never ships unlabeled. */
  label: string
  disabled?: boolean
  title?: string | undefined
}): React.ReactNode {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      title={title}
      disabled={disabled}
      className={css.switch}
      /* The row around a switch is often clickable too; without this the click
         would toggle twice and appear to do nothing. */
      onClick={(event) => { event.stopPropagation(); onChange(!checked) }}
    >
      <span className={css.switchThumb} />
    </button>
  )
}

/** A downward chevron for the collapsible Plugins-page card. */
export function ChevronDown({ open }: { open: boolean }): React.ReactNode {
  return (
    <svg
      className={open ? `${css.chevron ?? ''} ${css.chevronOpen ?? ''}`.trim() : css.chevron}
      width="16"
      height="16"
      viewBox="0 0 16 16"
      fill="none"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M4 6l4 4 4-4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

/** A left chevron for the sidebar panel's back control. */
export function ChevronLeft(): React.ReactNode {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true" focusable="false">
      <path d="M10 3.5 5.5 8l4.5 4.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

/** A neutral avatar with an account glyph, for the signed-out empty state. */
export function UserGlyph(): React.ReactNode {
  return (
    <svg width="18" height="18" viewBox="0 0 16 16" fill="none" aria-hidden="true" focusable="false">
      <circle cx="8" cy="5.5" r="2.5" stroke="currentColor" strokeWidth="1.3" />
      <path d="M3.5 13.5c.6-2.4 2.4-3.6 4.5-3.6s3.9 1.2 4.5 3.6" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
    </svg>
  )
}

/** Join class names, skipping empties (CSS-module lookups are `string | undefined`). */
export function cx(...names: Array<string | undefined>): string {
  return names.filter(name => name !== undefined && name !== '').join(' ')
}
