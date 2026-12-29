import { useEffect, useState, type CSSProperties } from 'react'
import { Pause, Play, RotateCw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { DownloadRow, type RowDragProps } from '@/components/DownloadRow'
import { UiProvider } from '@/components/uiStore'
import { FINISH, LOOP_MS, previewAt, STEP_MS } from '@/dev/MotionFixture'
import { useMotionMode } from '@/lib/motionPreference'
import { cn } from '@/lib/utils'

const drag: RowDragProps = {
  draggingId: null, overId: null,
  onDragStart() {}, onDragOverRow() {}, onDropRow() {}, onDragEnd() {},
}

export function MotionReplay() {
  const [speed, setSpeed] = useState(1)
  const [playing, setPlaying] = useState(true)
  const [time, setTime] = useState(0)
  const [start, setStart] = useState(Date.now)
  const [details, setDetails] = useState<boolean | null>(null)
  const { reduced } = useMotionMode()

  function restart() {
    setTime(0)
    setStart(Date.now())
    setDetails(null)
    setPlaying(true)
  }

  useEffect(() => {
    if (!playing) return
    const timer = window.setInterval(() => {
      setTime(t => t + STEP_MS)
    }, STEP_MS / speed)
    return () => window.clearInterval(timer)
  }, [playing, speed, start])

  useEffect(() => {
    if (time >= LOOP_MS) restart()
  }, [time])

  const { sample, companion, phase } = previewAt(time, start)
  const expanded = details ?? (time >= 700 && time < FINISH + 600)
  const rows = time >= FINISH + 1000 ? [companion, sample] : [sample, companion]

  return (
    <section aria-label="Download preview" className="av-replay">
      <div className="flex items-center justify-between gap-4 pb-5">
        <div>
          <h2 className="text-[18px] font-medium tracking-tight text-fg">Download preview</h2>
          <p className="mt-1 text-[13px] text-fg-mute">Simulated transfer · No network usage</p>
        </div>
        <div className="flex items-center gap-2">
          <div className="mr-1 flex items-center rounded-md border border-ln-700 p-0.5" role="group" aria-label="Playback speed">
            {[1, 0.5].map(rate => (
              <button
                key={rate}
                type="button"
                onClick={() => setSpeed(rate)}
                aria-pressed={speed === rate}
                className={cn(
                  'numeric rounded px-2.5 py-1 text-[13px] transition-colors',
                  speed === rate ? 'bg-ink-750 text-fg' : 'text-fg-mute hover:text-fg-soft',
                )}
              >
                {rate}×
              </button>
            ))}
          </div>
          <Button variant="outline" aria-label={playing ? 'Pause preview' : 'Play preview'} onClick={() => setPlaying(v => !v)}>
            {playing ? <Pause /> : <Play />}
          </Button>
          <Button variant="outline" onClick={restart}><RotateCw /> Replay</Button>
        </div>
      </div>

      {/* A recording surface. Only the transport controls above and below
          respond to input, so row actions cannot reach the user's queue. */}
      <div
        key={start}
        ref={el => { if (el) el.inert = true }}
        className="overflow-hidden rounded-[10px] border border-ln-900 bg-ink-950"
        style={{ '--progress-tick': `${playing ? STEP_MS / speed : 0}ms` } as CSSProperties}
      >
        <UiProvider>
          {rows.map(item => (
            <DownloadRow key={item.id} item={item} expanded={item === sample && expanded}
              drag={drag} queuePos={null} graphSeconds={15} />
          ))}
        </UiProvider>
      </div>

      <div className="mt-4 flex items-center justify-between gap-4 text-[13px] text-fg-mute">
        <span className="numeric font-mono text-[11px] uppercase tracking-[0.12em]" aria-live="polite">
          {playing ? phase : 'Preview paused'}
        </span>
        <button type="button" onClick={() => setDetails(!expanded)}
          className="underline decoration-ln-700 underline-offset-2 hover:text-fg-soft">
          {expanded ? 'Hide details' : 'Show details'}
        </button>
      </div>
      {reduced && <p className="mt-3 text-[13px] text-fg-mute">Reduced motion is on.</p>}
    </section>
  )
}
