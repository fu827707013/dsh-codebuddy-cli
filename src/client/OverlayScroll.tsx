import { useEffect, useRef, useState } from 'react'
import css from './CodeBuddyPluginCard.module.css'

/**
 * A scroll container whose scrollbar floats above the content.
 *
 * The host settings shell and the card both scroll in place: a native bar
 * there reserves layout width, appears only on tall tabs, and shifts the
 * right-aligned header controls when it comes and goes. This component keeps
 * that container as the scroller (so wheel scrolling, sticky children and
 * `max-height` bounds keep working) but hides the native bar and paints a
 * thin thumb over the content instead.
 *
 * The thumb is rendered inside a zero-height `position: sticky` marker at the
 * top of the scroller, which keeps its coordinates anchored to the scrollport
 * rather than the (scrolling) content box.
 */
export function OverlayScroll({ className, children }: {
  className?: string | undefined
  children: React.ReactNode
}): React.ReactNode {
  const hostRef = useRef<HTMLDivElement>(null)
  const [thumb, setThumb] = useState<{ top: number, height: number, track: number } | undefined>(undefined)

  useEffect(() => {
    const host = hostRef.current
    if (host === null) return
    const update = (): void => {
      const track = host.clientHeight
      const content = host.scrollHeight
      if (track <= 0 || content <= track + 1) {
        setThumb(undefined)
        return
      }
      const height = Math.max(20, Math.round(track * track / content))
      const top = Math.round((track - height) * host.scrollTop / (content - track))
      setThumb({ top, height, track })
    }
    update()
    host.addEventListener('scroll', update, { passive: true })
    const observer = new ResizeObserver(update)
    observer.observe(host)
    return () => {
      host.removeEventListener('scroll', update)
      observer.disconnect()
    }
  }, [])

  return (
    <div ref={hostRef} className={className === undefined ? css.scrollRail : `${css.scrollRail} ${className}`}>
      {thumb === undefined ? null : (
        <div className={css.scrollThumbWrap} aria-hidden="true">
          <div className={css.scrollOverlay} style={{ height: thumb.track - 4 }}>
            <div className={css.scrollThumb} style={{ height: thumb.height, transform: `translateY(${thumb.top}px)` }} />
          </div>
        </div>
      )}
      {children}
    </div>
  )
}
