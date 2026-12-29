import { useEffect, useMemo, useRef, useState } from 'react'
import type { DownloadItem } from '@/engine/types'
import { formatSpeed } from '@/lib/format'

/*
  TransferSpeedGraph — the historical transfer-speed chart.

  A technical reading, not a decoration: one fine vertical stroke per
  recorded sample, a shared horizontal baseline they stand on, a thin
  line tracing their upper endpoints, and a small white marker at the
  most recent sample. Time runs left to right across the previous 60
  seconds; height is transfer rate.

  Every value is a real measurement from the engine's bounded per-item
  history buffer. Only the expanded download renders this component, and
  the list itself never re-renders because of it.

  Deliberately absent: gridlines, axis ticks, legends, area fills,
  gradients, and animation of the data itself.
*/

const H = 92
const STROKE_W = 1.5
const N = 80 // samples drawn across the 60-second window
const BASELINE_H = 1

interface Sample {
  i: number
  speed: number
  x: number
}

export function TransferSpeedGraph({ item, seconds = 60 }: { item: DownloadItem; seconds?: number }) {
  const wrapRef = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)
  const [hover, setHover] = useState<number | null>(null)

  /*
    The measured width is the plot area, never more than the cell actually
    offers. A fractional measurement can round up past its container,
    which is exactly how a chart acquires a horizontal scrollbar, so the
    value is floored and the SVG is drawn at precisely that size.
  */

  useEffect(() => {
    const el = wrapRef.current
    if (!el) return
    const measure = () => setWidth(Math.floor(el.getBoundingClientRect().width))
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  /*
    Downsample the engine's 150-sample buffer to the ~80 strokes the chart
    draws, keeping the peak of each bucket so a brief spike is never
    averaged away. The window is anchored at the right edge: the newest
    sample is always the last stroke, at "now".
  */
  const samples = useMemo<Sample[]>(() => {
    if (width <= 0) return []
    const history = item.speedHistory
    if (history.length === 0) return []
    const out: Sample[] = []
    const bucket = history.length / N
    for (let s = 0; s < N; s++) {
      const from = Math.floor(s * bucket)
      const to = Math.max(from + 1, Math.floor((s + 1) * bucket))
      let peak = 0
      for (let i = from; i < to && i < history.length; i++) {
        if (history[i] > peak) peak = history[i]
      }
      out.push({ i: s, speed: peak, x: 3 + (s / (N - 1)) * (width - 6) })
    }
    return out
  }, [item.speedHistory, width])

  const scaleMax = useMemo(() => {
    let m = 0
    for (const s of samples) if (s.speed > m) m = s.speed
    if (item.speed > m) m = item.speed
    if (m <= 0) return 1
    const head = m * 1.15
    const mag = Math.pow(10, Math.floor(Math.log10(head)))
    return Math.ceil(head / mag) * mag
  }, [samples, item.speed])

  const chartH = H - BASELINE_H - 6 // headroom above the baseline
  const yFor = (speed: number) => H - BASELINE_H - Math.max(1, (speed / scaleMax) * chartH)

  /* The polyline over the stroke tops — the "connecting upper endpoints". */
  const linePath = useMemo(() => {
    if (samples.length < 2) return ''
    return samples
      .map((s, idx) => `${idx === 0 ? 'M' : 'L'}${s.x.toFixed(1)},${yFor(s.speed).toFixed(1)}`)
      .join(' ')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [samples, scaleMax])

  const byIndex = useMemo(() => {
    const map = new Map<number, Sample>()
    for (const s of samples) map.set(s.i, s)
    return map
  }, [samples])

  const onMove = (e: React.MouseEvent<HTMLElement>) => {
    if (samples.length < 2 || width <= 0) return
    const rect = e.currentTarget.getBoundingClientRect()
    const x = e.clientX - rect.left
    const idx = Math.round((x / width) * (N - 1))
    setHover(byIndex.has(idx) ? idx : null)
  }

  const hovered = hover !== null ? byIndex.get(hover) : undefined
  const idle = useMemo(
    () => item.speedHistory.every((v) => v <= 0) && item.status !== 'downloading',
    [item.speedHistory, item.status],
  )

  const last = samples.length > 0 ? samples[samples.length - 1] : undefined

  return (
    <div className="w-full min-w-0 max-w-full">
      {/* the two contextual labels above the chart */}
      <div className="mb-2 flex min-w-0 items-baseline justify-between gap-3">
        <span className="truncate text-[12px] leading-none text-fg-soft">Transfer speed</span>
        <span className="shrink-0 whitespace-nowrap text-[12px] leading-none text-fg-mute">
          Last {seconds} seconds
        </span>
      </div>

      <div
        ref={wrapRef}
        className="relative w-full min-w-0 max-w-full select-none overflow-hidden"
        onMouseMove={onMove}
        onMouseLeave={() => setHover(null)}
        style={{ cursor: !idle && samples.length > 1 ? 'crosshair' : undefined }}
      >
        <svg width={width || 1} height={H} className="block" aria-hidden>
          {/* the shared baseline every stroke stands on */}
          <rect x={0} y={H - BASELINE_H} width={Math.max(0, width)} height={BASELINE_H} fill="#404040" />

          {!idle && (
            <>
              {/* one fine stroke per sample */}
              {samples.map((s) => {
                const y = yFor(s.speed)
                const isHover = hover === s.i
                return (
                  <rect
                    key={s.i}
                    x={s.x}
                    y={y}
                    width={STROKE_W}
                    height={H - BASELINE_H - y}
                    fill={isHover ? '#f2f2f2' : '#858585'}
                  />
                )
              })}

              {/* the line tracing the upper endpoints */}
              <path
                d={linePath}
                fill="none"
                stroke="#d8d8d8"
                strokeWidth={1}
                strokeLinejoin="round"
                strokeLinecap="round"
              />

              {/* the current position — a small white circular marker */}
              {last && (
                <circle cx={last.x} cy={yFor(last.speed)} r={2.75} fill="#f2f2f2" />
              )}
            </>
          )}

          {/* hover guide */}
          {hovered && (
            <rect x={hovered.x - 0.5} y={0} width={1} height={H} fill="#6e6e6e" />
          )}
        </svg>

        {idle && (
          <div className="absolute inset-0 flex items-center">
            <span className="text-[12px] text-fg-mute">No transfer recorded in this window.</span>
          </div>
        )}

        {hovered && (
          <HoverReadout width={width} x={hovered.x} sample={hovered} total={samples.length} seconds={seconds} />
        )}
      </div>

      {/* minimal axis annotation */}
      <div className="mt-2 flex items-baseline justify-between">
        <span className="numeric font-mono text-[11px] leading-none text-fg-faint">−{seconds}s</span>
        <span className="numeric font-mono text-[11px] leading-none text-fg-faint">Now</span>
      </div>
    </div>
  )
}

/*
  The exact historical value and when it was recorded. Position in the
  window is the timestamp: the chart spans the previous 60 seconds, so
  sample i of `total` sits (total - 1 - i) / (total - 1) * 60 seconds
  before now.
*/
function HoverReadout({
  x,
  width,
  sample,
  total,
  seconds,
}: {
  seconds: number
  x: number
  width: number
  sample: Sample
  total: number
}) {
  const READOUT_W = 150
  const left = Math.max(0, Math.min(Math.max(0, width) - READOUT_W, x - READOUT_W / 2))
  const ago = total > 1 ? ((total - 1 - sample.i) / (total - 1)) * seconds : 0
  const stamp = ago < 1 ? 'now' : `-${Math.round(ago)}s`
  return (
    <div
      className="pointer-events-none absolute -top-1 z-10 rounded-[5px] border border-ln-700 bg-ink-900 px-2.5 py-1.5"
      style={{ left, width: READOUT_W }}
    >
      <div className="numeric text-[12px] font-medium leading-none text-fg">
        {sample.speed > 0 ? formatSpeed(sample.speed) : 'No transfer'}
      </div>
      <div className="numeric mt-1 font-mono text-[10px] leading-none text-fg-mute">{stamp}</div>
    </div>
  )
}
