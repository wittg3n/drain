import type { DownloadItem, DownloadStatus } from '@/engine/types'

/*
  MotionFixture — a deterministic, development-only transfer used to
  exercise and review the interface's motion.

  It is a FIXTURE, not a download. It performs no network request, writes
  nothing to disk, touches no history, and has no connection to the real
  engine. It produces a stream of plain `DownloadItem` snapshots so the
  real row, the real segmented bar, the real speed graph and the real
  handlers can be driven through a scripted sequence and watched.

  The sequence:
    start at zero → expand its graph → pause near 34% → resume →
    connection loss near 55% → hold two seconds → retry from the saved
    byte offset → finish at 100% → brief completion state.

  Progress is interpolated toward CONFIRMED bytes only. On pause and on
  failure the interpolation freezes: the bar never overshoots the bytes
  the engine has actually acknowledged, and it never animates from zero
  when React re-renders.
*/

export const FIXTURE_ID = 'motion-fixture'
export const FIXTURE_SIZE = 128 * 1024 * 1024 // 128 MB
/** A second, independent transfer so the aggregate speed stays truthful. */
export const FIXTURE_COMPANION_ID = 'motion-fixture-companion'

export type Phase =
  | 'idle'
  | 'downloading'
  | 'paused'
  | 'reconnecting'
  | 'retrying'
  | 'completed'

export interface FixtureFrame {
  /** Bytes the engine has confirmed. */
  confirmed: number
  /** Bytes the bar is drawing toward — always <= confirmed. */
  displayed: number
  status: DownloadStatus
  transient: boolean
  phase: Phase
  speed: number
  /** Milliseconds since the script started. */
  t: number
  /** A short line the harness can print beside the fixture. */
  note: string
}

/* ---- the timeline, in milliseconds --------------------------------- */

const PAUSE_AT = 0.34
const LOSS_AT = 0.55
const LOSS_HOLD_MS = 2000
const FULL_MS = 9000 // a full pass at 1× — the brief's ten seconds, roughly

/** Bytes confirmed per ms at 1× playback. */
const RATE = FIXTURE_SIZE / FULL_MS

/**
 * The percentage the script is at, as a function of elapsed time. Pausing
 * and the connection-loss hold both consume wall-clock time without
 * advancing progress, so this maps elapsed time onto a progress fraction
 * rather than treating time as progress.
 */
function progressAt(t: number): { frac: number; phase: Phase; note: string } {
  const tPause = PAUSE_AT * FULL_MS
  const tLoss = LOSS_AT * FULL_MS
  // the script's "moving" time excludes the two stationary periods
  const pauseHold = 1500
  const tResume = tPause + pauseHold
  const tLossStart = tResume + (tLoss - tPause)
  const tRetry = tLossStart + LOSS_HOLD_MS

  if (t < tPause) {
    return { frac: t / FULL_MS, phase: 'downloading', note: 'transferring' }
  }
  if (t < tResume) {
    return { frac: PAUSE_AT, phase: 'paused', note: 'paused by the user' }
  }
  if (t < tLossStart) {
    const moved = t - tResume
    return {
      frac: PAUSE_AT + moved / FULL_MS,
      phase: 'downloading',
      note: 'resumed',
    }
  }
  if (t < tRetry) {
    return { frac: LOSS_AT, phase: 'reconnecting', note: 'connection lost — holding' }
  }
  if (t < tRetry + 900) {
    return { frac: LOSS_AT, phase: 'retrying', note: 'retrying from the saved offset' }
  }
  const moved = t - (tRetry + 900)
  const frac = LOSS_AT + moved / FULL_MS
  if (frac < 1) {
    return { frac, phase: 'downloading', note: 'transferring' }
  }
  return { frac: 1, phase: 'completed', note: 'complete' }
}

export const SCRIPT_END_MS = (() => {
  const tPause = PAUSE_AT * FULL_MS
  const pauseHold = 1500
  const tResume = tPause + pauseHold
  const tLossStart = tResume + (LOSS_AT - PAUSE_AT) * FULL_MS
  const tRetry = tLossStart + LOSS_HOLD_MS
  // the remaining fraction after the retry, back at full rate
  const remaining = (1 - LOSS_AT) * FULL_MS
  return tRetry + 900 + remaining
})()

/*
  The runner. It owns a clock, a confirmed-bytes counter and a displayed
  value that eases toward the confirmed one. Nothing here reaches the
  network or the real engine.
*/
export class MotionFixture {
  private startedAt = 0
  private timer: number | null = null
  private displayed = 0
  private lastFrame = 0
  private history: number[] = []
  private phase: Phase = 'idle'
  private companion = 0
  /** Total time the fixture has run, including its stationary holds. */
  private elapsed = 0

  constructor(
    private readonly onFrame: (item: DownloadItem, companion: DownloadItem) => void,
    private readonly rate = 1,
  ) {}

  get phaseName(): Phase {
    return this.phase
  }

  start() {
    this.stop()
    this.startedAt = performance.now()
    this.elapsed = 0
    this.displayed = 0
    this.history = []
    this.companion = 0
    this.phase = 'downloading'
    this.lastFrame = 0
    const step = () => {
      const now = performance.now()
      const dt = Math.min(64, now - (this.lastFrame || now))
      this.lastFrame = now
      this.elapsed += dt * this.rate
      this.advance(dt * this.rate)
      this.timer = window.setTimeout(step, 16)
    }
    this.timer = window.setTimeout(step, 16)
  }

  stop() {
    if (this.timer !== null) {
      window.clearTimeout(this.timer)
      this.timer = null
    }
    this.phase = 'idle'
  }

  private advance(dt: number) {
    const { frac, phase, note } = progressAt(this.elapsed)
    this.phase = phase
    const confirmed = Math.round(frac * FIXTURE_SIZE)

    // Ease the drawn bar toward the confirmed byte count. The easing is
    // one-directional: it never runs ahead of what has been confirmed,
    // and it freezes entirely while the transfer is not moving.
    const moving = phase === 'downloading' || phase === 'retrying'
    if (moving) {
      const gap = confirmed - this.displayed
      // about 260ms to close a gap, framerate-independent
      this.displayed += gap * Math.min(1, dt / 260)
      if (confirmed - this.displayed < 1) this.displayed = confirmed
    } else {
      // freeze: neither forward nor backward
      this.displayed = Math.min(this.displayed, confirmed)
    }

    // the speed graph keeps its own samples from real elapsed time
    const speedNow =
      phase === 'downloading' || phase === 'retrying'
        ? RATE * 1000 * (0.86 + 0.14 * Math.sin(this.elapsed / 900))
        : 0
    this.history.push(speedNow)
    if (this.history.length > 150) this.history.shift()

    // the companion transfer runs steadily so the aggregate stays correct
    this.companion = 3.2e6

    this.onFrame(this.item(confirmed, note, speedNow), this.companionItem())
  }

  private item(confirmed: number, note: string, speed: number): DownloadItem {
    // `retrying` is a failed row in recovery: the status stays `failed`
    // with `transient` set, which is what the row reads to show
    // "Retrying…" and to hold its Retry button disabled. The error stays
    // on the item until recovery completes, as a real engine would keep it.
    const status: DownloadStatus =
      this.phase === 'paused'
        ? 'paused'
        : this.phase === 'reconnecting' || this.phase === 'retrying'
          ? 'failed'
          : this.phase === 'completed'
            ? 'completed'
            : 'downloading'

    return {
      id: FIXTURE_ID,
      url: 'https://media.archivefilm.org/samples/Sample_128MB.bin',
      name: 'Sample_128MB.bin',
      destination: '/Users/nora/Downloads',
      status,
      size: FIXTURE_SIZE,
      // the row draws the *confirmed* figure, so the secondary line and the
      // percentage never claim bytes that have not arrived
      downloaded: Math.round(this.displayed),
      speed: status === 'downloading' ? speed : 0,
      speedLimit: null,
      priority: 'normal',
      scheduledAt: null,
      addedAt: this.startedAt,
      completedAt: this.phase === 'completed' ? Date.now() : null,
      // preserved through recovery, cleared only once the transfer is whole
      error: this.phase === 'reconnecting' || this.phase === 'retrying' ? 'Connection lost' : null,
      resumable: true,
      retries: this.phase === 'retrying' || this.phase === 'completed' ? 1 : 0,
      transient: this.phase === 'reconnecting' || this.phase === 'retrying',
      connections: this.phase === 'downloading' ? 8 : 0,
      maxConnections: 8,
      portions: [],
      portionCount: 200,
      speedHistory: this.history.slice(),
    } as DownloadItem & { note?: string }
  }

  private companionItem(): DownloadItem {
    return {
      id: FIXTURE_COMPANION_ID,
      url: 'https://media.archivefilm.org/samples/Companion.bin',
      name: 'Companion.bin',
      destination: '/Users/nora/Downloads',
      status: 'downloading',
      size: 4.6e9,
      downloaded: 1.56e9,
      speed: this.companion,
      speedLimit: null,
      priority: 'normal',
      scheduledAt: null,
      addedAt: this.startedAt,
      completedAt: null,
      error: null,
      resumable: true,
      retries: 0,
      transient: false,
      connections: 8,
      maxConnections: 8,
      portions: [],
      portionCount: 200,
      speedHistory: this.history.map(() => this.companion),
    }
  }
}
