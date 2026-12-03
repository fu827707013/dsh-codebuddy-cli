import { useEffect, useRef, useState } from 'react'
import css from './CodeBuddyPluginCard.module.css'

/**
 * A scroll viewport whose scrollbar floats above the content.
 *
 * The host settings shell draws its own scroll container, and a native
 * scrollbar there consumes layout width: it appears only on tall tabs, so the
 * right-aligned header controls shift sideways when the tab changes. This
 * component hides the native bar and paints a thin thumb over the content,
 * which is both narrower and stable across tabs.
 *
 * The wrapper owns the bounds (`max-height`/`flex` from the caller's class);
 * the inner body scrolls and reports a proportional thumb position via a
 * passive scroll listener plus a ResizeObserver for content changes.
 */
export function OverlayScroll({ className, children }: {
  className?: string | undefined
  children: React.ReactNode
}): React.ReactNode {
  const bodyRef = useRef<HTMLDivElement>(null)
  const [thumb, setThumb] = useState<{ top: number, height: number } | undefined>(undefined)

  useEffect(() => {
    const body = bodyRef.current
    if (body === null) return
    const update = (): void => {
      const track = body.clientHeight
      const content = body.scrollHeight
      if (track <= 0 || content <= track + 1) {
        setThumb(undefined)
        return
      }
      const height = Math.max(20, Math.round(track * track / content))
      const top = Math.round((track - height) * body.scrollTop / (content - track))
      setThumb({ top, height })
    }
    update()
    body.addEventListener('scroll', update, { passive: true })
    const observer = new ResizeObserver(update)
    observer.observe(body)
    return () => {
      body.removeEventListener('scroll', update)
      observer.disconnect()
    }
  }, [])

  return (
    <div className={className === undefined ? css.scrollHost : `${css.scrollHost} ${className}`}>
      <div ref={bodyRef} className={css.scrollBody}>{children}</div>
      {thumb === undefined ? null : (
        <div className={css.scrollOverlay} aria-hidden="true">
          <div className={css.scrollThumb} style={{ height: thumb.height, transform: `translateY(${thumb.top}px)` }} />
        </div>
      )}
    </div>
  )
}
