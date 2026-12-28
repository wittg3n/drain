import { useEffect, useMemo, useRef, useState } from 'react'
import type { DownloadItem, DownloadStatus } from '@/engine/types'
import { cn } from '@/lib/utils'

/*
  SegmentedProgress — the product's signature progress indicator.

  A horizontal sequence of narrow, equally spaced vertical rectangular
  strokes. Progress advances segment by segment; the leading segment is
  partially filled so the reading is exact rather than quantised.

  Sizing is driven by the container, never the reverse. The component
  measures the width it is given and derives how many whole segments fit,
  so it can never force its parent wider and can never overflow its grid
  cell. The SVG is rendered at exactly the measured width with no
  intrinsic size of its own.

  Colour is never used to carry state: only luminance distinguishes
  completed, remaining, paused and failed segments. When the server
  reports no content length the indicator becomes indeterminate — the
  segments breathe slowly instead of claiming a completion that is not
  known.

  Deliberately not: a rounded continuous bar, a circular indicator, a
  glow, a gradient, a shimmer, or a full-width separator.
*/

const SEG_W = 2.5
const SEG_GAP = 2.5
const PITCH = SEG_W + SEG_GAP
const SEG_H = 14
/** The indicator's natural size, used until the container is measured. */
const PREFERRED_COUNT = 40
/** Below this many segments the reading stops being legible; the
 *  indicator is allowed to shrink further only by compressing pitch. */
const MIN_COUNT = 12

/* Completed segments per state — amplitude, never hue. */
const COMPLETE_FILL: Record<DownloadStatus, string> = {
  downloading: '#e6e6e6',
  paused: '#929292',
  failed: '#878787',
  completed: '#e6e6e6',
  queued: '#6e6e6e',
}

const REMAINING_FILL: Record<DownloadStatus, string> = {
  downloading: '#343434',
  paused: '#343434',
  failed: '#343434',
  completed: '#343434',
  queued: '#2a2a2a',
}

export function SegmentedProgress({
  item,
  className,
}: {
  item: DownloadItem
  className?: string
}) {
  const hostRef = useRef<HTMLSpanElement>(null)
  const [available, setAvailable] = useState(0)

  useEffect(() => {
    const el = hostRef.current
    if (!el) return
    const measure = () => setAvailable(el.getBoundingClientRect().width)
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  /*
    Segment geometry from the measured width. With a healthy width the
    full preferred count is used at the designed pitch; as the container
    narrows the count drops first, and only then does the pitch compress,
    so the indicator stays legible instead of becoming a solid block.
  */
  const { count, width, pitch } = useMemo(() => {
    if (available <= 0) {
      const natural = PREFERRED_COUNT * PITCH - SEG_GAP
      return { count: PREFERRED_COUNT, width: natural, pitch: PITCH }
    }
    const fits = Math.floor((available + SEG_GAP) / PITCH)
    if (fits >= PREFERRED_COUNT) {
      return { count: PREFERRED_COUNT, width: PREFERRED_COUNT * PITCH - SEG_GAP, pitch: PITCH }
    }
    if (fits >= MIN_COUNT) {
      return { count: fits, width: fits * PITCH - SEG_GAP, pitch: PITCH }
    }
    // Very narrow: keep MIN_COUNT segments and compress the pitch so the
    // component still fits the cell exactly.
    const compressed = Math.max(0.6, (available - (MIN_COUNT - 1) * 0.6) / MIN_COUNT)
    return { count: MIN_COUNT, width: available, pitch: compressed + 0.6 }
  }, [available])

  const indeterminate = item.size === null && item.status !== 'completed'

  /* Exact completion, so the leading segment can be partially filled. */
  const exact = useMemo(() => {
    if (item.status === 'completed') return count
    if (item.size === null || item.size <= 0) return 0
    return (item.downloaded / item.size) * count
  }, [item.downloaded, item.size, item.status, count])

  const whole = Math.floor(exact)
  const fraction = exact - whole

  const completeFill = COMPLETE_FILL[item.status]
  const remainingFill = REMAINING_FILL[item.status]

  const segW = Math.max(1, pitch - 0.6)

  /*
    The host is a block that takes whatever width the grid cell offers and
    never contributes intrinsic width to it (`width:100%`, `min-width:0`).
    The SVG inside is drawn at exactly the measured size.
  */
  const svg = indeterminate ? (
    <svg
      width={width}
      height={SEG_H}
      viewBox={`0 0 ${width} ${SEG_H}`}
      className="block"
      aria-hidden
      data-indeterminate="true"
      style={{ maxWidth: '100%' }}
    >
      {Array.from({ length: count }, (_, i) => (
        <rect
          key={i}
          x={i * pitch}
          y={0}
          width={segW}
          height={SEG_H}
          fill="#343434"
          style={{
            animation: 'av-seg-pulse 1900ms ease-in-out infinite',
            animationDelay: `${(i % 10) * 90}ms`,
          }}
        />
      ))}
    </svg>
  ) : (
    <svg
      width={width}
      height={SEG_H}
      viewBox={`0 0 ${width} ${SEG_H}`}
      className="block"
      aria-hidden
      style={{ maxWidth: '100%' }}
    >
      {Array.from({ length: count }, (_, i) => {
        if (i < whole) {
          return (
            <rect key={i} x={i * pitch} y={0} width={segW} height={SEG_H} fill={completeFill} />
          )
        }
        if (i === whole && fraction > 0.01) {
          /* the leading segment fills from the bottom, so a partial
             advance is legible without changing the segment's geometry */
          const h = Math.max(1, fraction * SEG_H)
          return (
            <g key={i}>
              <rect x={i * pitch} y={0} width={segW} height={SEG_H} fill={remainingFill} />
              <rect
                x={i * pitch}
                y={SEG_H - h}
                width={segW}
                height={h}
                fill={completeFill}
              />
            </g>
          )
        }
        return (
          <rect key={i} x={i * pitch} y={0} width={segW} height={SEG_H} fill={remainingFill} />
        )
      })}
    </svg>
  )

  return (
    <span
      ref={hostRef}
      className={cn('block min-w-0 w-full max-w-full overflow-hidden', className)}
      role="img"
      aria-label={
        indeterminate
          ? 'Downloaded so far; total size unknown'
          : `${Math.round(exact / Math.max(1, count) * 100)}% complete`
      }
    >
      {svg}
    </span>
  )
}
