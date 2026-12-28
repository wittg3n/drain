import { useEffect, useMemo, useRef, useState } from 'react'
import { RotateCw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { DownloadRow, type RowDragProps } from '@/components/DownloadRow'
import { UiProvider } from '@/components/uiStore'
import { useEngineSnapshot } from '@/engine/useEngine'
import { MotionFixture, type Phase } from '@/dev/MotionFixture'
import { useMotionMode } from '@/lib/motionPreference'
import type { DownloadItem } from '@/engine/types'
import { cn } from '@/lib/utils'

/*
  MotionReplay — the scripted transfer preview inside Settings → Motion.

  It drives the REAL download row, the REAL segmented bar, the REAL speed
  graph and the REAL handlers through a deterministic 128 MB sequence. The
  event source is a local fixture: it makes no network request, writes
  nothing to disk, touches no history, and never dispatches to the engine
  or contributes to the global speed counters. Only this preview changes
  when its speed control moves.

  Every timer and subscription it creates is torn down when Settings is
  left, so nothing keeps running in the background.
*/

const SPEEDS = [
  { value: 1, label: '1×' },
  { value: 0.5, label: '0.5×' },
] as const

export function MotionReplay() {
  // The row consumes UI context (expansion, focus). The preview supplies
  // its own so it cannot disturb the real list's state.
  return (
    <UiProvider>
      <Replay />
    </UiProvider>
  )
}

function Replay() {
  const [speed, setSpeed] = useState<1 | 0.5>(1)
  const [runId, setRunId] = useState(0) // bumping this restarts cleanly
  const [fixtureItem, setFixtureItem] = useState<DownloadItem | null>(null)
  const [companion, setCompanion] = useState<DownloadItem | null>(null)
  const [phase, setPhase] = useState<Phase>('idle')
  const [expanded, setExpanded] = useState(false)
  const { reduced } = useMotionMode()
  const snapshot = useEngineSnapshot()
  const runnerRef = useRef<MotionFixture | null>(null)

  // Built once per run. `runId` and `speed` are its dependencies, so a
  // change tears the old runner down and starts a clean one.
  useEffect(() => {
    const runner = new MotionFixture((item, comp) => {
      setFixtureItem(item)
      setCompanion(comp)
    }, speed)
    runnerRef.current = runner
    setFixtureItem(null)
    setCompanion(null)
    setPhase('idle')
    setExpanded(false)
    runner.start()

    // A completed pass is held briefly, then replayed so the sequence can
    // be watched without touching the controls.
    const poll = window.setInterval(() => {
      const p = runner.phaseName
      setPhase(p)
      if (p === 'completed') {
        window.setTimeout(() => {
          if (runnerRef.current === runner) {
            runner.start()
            setExpanded(false)
          }
        }, 1600)
      }
    }, 220)

    return () => {
      // every timer the fixture owns, plus the poll, stops with the panel
      window.clearInterval(poll)
      runner.stop()
      runnerRef.current = null
    }
  }, [runId, speed])

  const drag = useMemo<RowDragProps>(
    () => ({
      draggingId: null,
      overId: null,
      onDragStart() {},
      onDragOverRow() {},
      onDropRow() {},
      onDragEnd() {},
    }),
    [],
  )

  const described =
    phase === 'idle'
      ? 'starting'
      : phase === 'completed'
        ? 'complete — replaying'
        : phase === 'reconnecting'
          ? 'connection lost — holding'
          : phase === 'retrying'
            ? 'retrying from the saved offset'
            : phase === 'paused'
              ? 'paused'
              : 'transferring'

  return (
    <section aria-label="Download preview">
      {/* ---- the control row ---- */}
      <div className="flex items-center justify-between gap-6 border-b border-ln-900 pb-5">
        <div className="min-w-0">
          <div className="text-[15px] text-fg">Download preview</div>
          <div className="mt-1 text-[13px] text-fg-mute">
            Simulated transfer · No network usage
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-3">
          <div className="flex items-center gap-1" role="group" aria-label="Playback speed">
            {SPEEDS.map((s) => (
              <button
                key={s.value}
                type="button"
                onClick={() => setSpeed(s.value)}
                aria-pressed={speed === s.value}
                className={cn(
                  'numeric rounded-[5px] border px-2.5 py-1.5 text-[13px] transition-colors duration-hover ease-out',
                  speed === s.value
                    ? 'border-ln-500 bg-ink-750 text-fg'
                    : 'border-ln-700 text-fg-mute hover:border-ln-500 hover:text-fg-soft',
                )}
              >
                {s.label}
              </button>
            ))}
          </div>

          <Button
            variant="outline"
            className="h-9 gap-2"
            onClick={() => setRunId((n) => n + 1)}
          >
            <RotateCw className="size-4" strokeWidth={1.75} />
            Replay
          </Button>
        </div>
      </div>

      {/* ---- the preview itself ---- */}
      <div className="mt-5 overflow-hidden rounded-[10px] border border-ln-900 bg-ink-950">
        {fixtureItem ? (
          <>
            <DownloadRow item={fixtureItem} expanded={expanded} drag={drag} queuePos={null} />
            {companion && (
              <DownloadRow item={companion} expanded={false} drag={drag} queuePos={null} />
            )}
          </>
        ) : (
          <div className="px-7 py-8 text-[13px] text-fg-mute">Starting the preview…</div>
        )}
      </div>

      <div className="mt-3 flex items-center justify-between gap-4">
        <span className="font-mono text-[11px] uppercase tracking-[0.12em] text-fg-faint">
          {described}
        </span>
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="text-[13px] text-fg-mute underline decoration-ln-700 underline-offset-2 transition-colors duration-hover hover:text-fg-soft"
        >
          {expanded ? 'Hide details' : 'Show details'}
        </button>
      </div>

      {reduced && (
        <p className="mt-3 text-[13px] text-fg-mute">
          Reduced motion is on, so the preview updates its values without animating between them.
        </p>
      )}

      {/* The real list is read so this component re-renders with the engine
          tick, keeping the preview's cadence in step with the app; it does
          not consume the value. */}
      <span hidden>{snapshot.items.length}</span>
    </section>
  )
}
