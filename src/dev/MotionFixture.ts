import type { DownloadItem } from '@/engine/types'

// All times are simulated milliseconds. A pure timeline lets replay, pause
// and slow motion share the same samples without scheduling extra timers.
export const STEP_MS = 100
const SIZE = 128_000_000
const TRAVEL = 9000
const PAUSE = TRAVEL * 0.34
const RESUME = PAUSE + 1500
const LOSS = TRAVEL * 0.55 + (RESUME - PAUSE)
const RETRY = LOSS + 2000
const RECOVER = RETRY + 900
export const FINISH = TRAVEL + (RESUME - PAUSE) + (RECOVER - LOSS)
export const LOOP_MS = FINISH + 2400

function transferAt(t: number) {
  if (t < PAUSE) return { phase: 'Downloading', progress: t / TRAVEL }
  if (t < RESUME) return { phase: 'Paused', progress: 0.34 }
  if (t < LOSS) return { phase: 'Resumed', progress: 0.34 + (t - RESUME) / TRAVEL }
  if (t < RETRY) return { phase: 'Connection lost', progress: 0.55 }
  if (t < RECOVER) return { phase: 'Retrying', progress: 0.55 }
  if (t < FINISH) return { phase: 'Resumed', progress: 0.55 + (t - RECOVER) / TRAVEL }
  return { phase: 'Completed', progress: 1 }
}

function speedAt(t: number) {
  if (t < 0 || (t >= PAUSE && t < RESUME) || (t >= LOSS && t < RECOVER) || t >= FINISH) return 0
  return (SIZE * 1000 / TRAVEL) * (1 + 0.16 * Math.sin(t / 380) + 0.08 * Math.sin(t / 87))
}

export function previewAt(t: number, start: number) {
  const { phase, progress } = transferAt(t)
  const failed = phase === 'Connection lost' || phase === 'Retrying'
  // Keep the numeric rate readable while the graph samples at 10 Hz.
  const rateTime = Math.floor(t / 400) * 400
  const speed = speedAt(t) === 0 ? 0 : speedAt(rateTime) || speedAt(t)
  const sample: DownloadItem = {
    id: 'motion-fixture',
    name: 'Sample_128MB.bin',
    url: 'https://media.example.org/Sample_128MB.bin',
    destination: '/Users/nora/Downloads',
    status: failed ? 'failed' : phase === 'Paused' ? 'paused' : phase === 'Completed' ? 'completed' : 'downloading',
    size: SIZE,
    downloaded: Math.round(SIZE * progress),
    speed,
    speedLimit: null,
    priority: 'normal',
    scheduledAt: null,
    addedAt: start,
    completedAt: t >= FINISH ? start + FINISH : null,
    error: failed ? 'Connection lost' : null,
    resumable: true,
    retries: t >= RETRY ? 1 : 0,
    transient: phase === 'Retrying',
    connections: speed > 0 ? 8 : 0,
    maxConnections: 8,
    portions: [],
    portionCount: 200,
    speedHistory: Array.from({ length: 150 }, (_, i) => speedAt(t - (149 - i) * STEP_MS)),
  }
  const companion: DownloadItem = {
    ...sample,
    id: 'motion-fixture-companion',
    name: 'Documentary_2160p.mp4',
    url: 'https://media.example.org/Documentary_2160p.mp4',
    status: 'downloading',
    size: 460_000_000,
    downloaded: 155_000_000 + 3200 * t,
    speed: 3_200_000,
    connections: 8,
    speedHistory: [],
    completedAt: null,
    error: null,
    transient: false,
    retries: 0,
  }
  return { sample, companion, phase }
}
