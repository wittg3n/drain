import {
  HISTORY_LENGTH,
  PORTION_COUNT,
  type DownloadItem,
  type Settings,
} from './types'

/*
  Seed composition — the first screen defined by the brief.

  01  Atlas_4K_Textures.zip      downloading   1.44 GB / 2.40 GB · 8.0 MB/s · 60% · 2 min left
  02  Documentary_2160p.mp4      downloading   3.2 MB/s · 34%
  03  Design_Resources.zip       queued        (position 1)
  04  Architecture_Archive.pdf   paused        47%
  05  Studio_Assets.7z           failed        connection interrupted
  06  Geist_Font_Family.zip      completed

  All numbers are internally consistent: bytes, speeds and time
  remaining were computed against each other, not chosen independently.
*/

function mulberry32(seed: number) {
  let a = seed >>> 0
  return function () {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/**
 * A believable transfer-speed history for a filled portion prefix:
 * a gentle ramp at the connection start, slow wave variation,
 * one or two congestion dips, fine noise.
 */
export function seededHistory(
  seed: number,
  filledCount: number,
  targetAvg: number,
): number[] {
  if (filledCount <= 0) return []
  const rnd = mulberry32(seed)
  const phase1 = rnd() * Math.PI * 2
  const phase2 = rnd() * Math.PI * 2
  // congestion events at two positions along the filled region
  const dip1 = 0.3 + rnd() * 0.12
  const dip2 = 0.62 + rnd() * 0.18
  const dip1Depth = 0.34 + rnd() * 0.14
  const dip2Depth = 0.5 + rnd() * 0.2
  const rampLen = Math.max(3, Math.min(12, Math.floor(filledCount * 0.07)))
  const noiseAmp = 0.05

  const raw: number[] = []
  for (let i = 0; i < filledCount; i++) {
    let v = 1
    // connection ramp
    if (i < rampLen) {
      const t = i / rampLen
      v *= 0.45 + 0.55 * t
    }
    // slow waves
    v *= 1 + 0.16 * Math.sin(i * 0.23 + phase1) + 0.08 * Math.sin(i * 0.067 + phase2)
    // congestion dips (gaussian)
    const rel = filledCount > 1 ? i / (filledCount - 1) : 0
    v *= 1 - dip1Depth * Math.exp(-Math.pow((rel - dip1) / 0.045, 2))
    v *= 1 - dip2Depth * Math.exp(-Math.pow((rel - dip2) / 0.05, 2))
    // fine noise
    v *= 1 + (rnd() * 2 - 1) * noiseAmp
    raw.push(Math.max(0.12, v))
  }
  // scale so the mean of the history matches the intended average
  const mean = raw.reduce((a, b) => a + b, 0) / raw.length
  const scale = targetAvg / (mean || 1)
  return raw.map((v) => v * scale)
}

/** Mean of the last few recorded samples — the "current" speed of a settled seed. */
function tailAvg(portions: number[], n = 6): number {
  if (portions.length === 0) return 0
  const tail = portions.slice(-Math.min(n, portions.length))
  return tail.reduce((a, b) => a + b, 0) / tail.length
}

/**
 * A believable 60-second transfer-speed history (one sample per tick,
 * oldest first) for a settled seed row.
 *
 *   base      the speed the connection was running at
 *   taper     samples at the end over which the rate falls to zero
 *             (paused and failed rows; the graph then reads
 *             "was transferring, then stopped")
 *   stall     one brief mid-history drop to near zero (a real stall)
 *   dip       one slower congestion stretch
 *
 * Where no taper is given the tail is settled so the graph's right edge
 * matches the speed the row displays.
 */
function seededSpeedHistory(
  seed: number,
  base: number,
  opts?: { taper?: number; stall?: boolean; dip?: boolean },
): number[] {
  const L = HISTORY_LENGTH
  if (base <= 0) return new Array<number>(L).fill(0)
  const rnd = mulberry32(seed * 7 + 13)
  const phase1 = rnd() * Math.PI * 2
  const phase2 = rnd() * Math.PI * 2
  const dipAt = L * (0.28 + rnd() * 0.36)
  const dipW = 4 + rnd() * 5
  const out: number[] = []
  for (let i = 0; i < L; i++) {
    let v = 1 + 0.14 * Math.sin(i * 0.09 + phase1) + 0.07 * Math.sin(i * 0.031 + phase2)
    if (opts?.dip) v *= 1 - 0.5 * Math.exp(-Math.pow((i - dipAt) / dipW, 2))
    out.push(Math.max(0.05, v * (1 + (rnd() * 2 - 1) * 0.045)))
  }
  if (opts?.stall) {
    const s = Math.floor(L * 0.55)
    out[s] = 0.012
    out[s + 1] = 0.004
  }
  const scale = (v: number) => Math.round(v * base)

  const taper = opts?.taper ?? 0
  if (taper > 0) {
    // fall to zero over the final samples — the row stopped transferring
    for (let i = L - taper; i < L; i++) {
      const t = (i - (L - taper)) / Math.max(1, taper - 1)
      out[i] = out[i] * (1 - t) * (1 - t)
    }
    out[L - 2] = 0
    out[L - 1] = 0
    return out.slice(0, L - taper).map((v) => scale(v)).concat(new Array(taper).fill(0))
  }

  // settle the tail so the final sample is the row's displayed speed
  const k = 8
  const tail = out.slice(-k)
  const avg = tail.reduce((a, b) => a + b, 0) / k
  const f = avg > 0 ? 1 / avg : 1
  const settled = out.slice(0, L - k).map((v) => scale(v))
  for (let i = L - k; i < L; i++) {
    const t = (i - (L - k)) / (k - 1)
    const target = 1 + (f - 1) * t
    settled.push(scale(out[i] * target))
  }
  settled[L - 1] = Math.round(base)
  return settled
}

/**
 * Gently settle the tail of a history so the displayed current speed is the
 * intended one (e.g. 8.0 MB/s with 2 minutes remaining on the seed file).
 * The correction is modest and shaped, not a flat overwrite, so the end of
 * the chart still looks measured rather than stamped.
 */
function settleTail(portions: number[], target: number, n = 6): number[] {
  if (portions.length === 0 || target <= 0) return portions
  const k = Math.min(n, portions.length)
  const tail = portions.slice(-k)
  const avg = tail.reduce((a, b) => a + b, 0) / tail.length
  if (avg <= 0) return portions
  // Shaped correction first (keeps the rise gentle), then an exact
  // normalization so the displayed current speed is the intended value.
  const factor = Math.max(0.6, Math.min(1.6, target / avg))
  const out = portions.slice()
  for (let i = out.length - k; i < out.length; i++) {
    const t = (i - (out.length - k)) / Math.max(1, k - 1)
    out[i] = out[i] * (1 + (factor - 1) * t)
  }
  const newTail = out.slice(-k)
  const newAvg = newTail.reduce((a, b) => a + b, 0) / newTail.length
  if (newAvg <= 0) return out
  const rescale = target / newAvg
  for (let i = out.length - k; i < out.length; i++) out[i] *= rescale
  return out
}

interface SeedSpec {
  seed: number
  url: string
  name: string
  destination: string
  status: DownloadItem['status']
  /* total bytes, or null when the server reports no content length */
  size: number | null
  /* fraction downloaded */
  progress: number
  /* intended settled average speed of history, bytes/s */
  avgSpeed: number
  speedLimit?: number | null
  priority?: DownloadItem['priority']
  error?: string | null
  retries?: number
  scheduledAt?: number | null
  completedMinutesAgo?: number
  addedHoursAgo: number
  connections?: number
  maxConnections?: number
  /* how the last 60 seconds of transfer-speed history should read */
  history?: { taper?: number; stall?: boolean; dip?: boolean }
}

const HOME = '/Users/nora/Downloads'

const SPECS: SeedSpec[] = [
  {
    seed: 20261227,
    url: 'https://cdn.textura.studio/releases/Atlas_4K_Textures.zip',
    name: 'Atlas_4K_Textures.zip',
    destination: HOME,
    status: 'downloading',
    size: 2.4e9, // 2.40 GB
    progress: 0.6, // 1.44 GB
    avgSpeed: 8.0e6, // 8.0 MB/s → 120 s remaining
    addedHoursAgo: 1.6,
  },
  {
    seed: 991733,
    url: 'https://media.archivefilm.org/renders/Documentary_2160p.mp4',
    name: 'Documentary_2160p.mp4',
    destination: HOME,
    status: 'downloading',
    size: 4.6e9,
    progress: 0.34,
    avgSpeed: 3.2e6,
    addedHoursAgo: 0.9,
  },
  {
    seed: 44897,
    url: 'https://cdn.nordpress.co/packs/Design_Resources.zip',
    name: 'Design_Resources.zip',
    destination: HOME,
    status: 'queued',
    size: 7.8e8,
    progress: 0,
    avgSpeed: 0,
    priority: 'normal',
    addedHoursAgo: 0.5,
  },
  {
    seed: 18772,
    url: 'https://archive.papyr-archive.org/volumes/Architecture_Archive.pdf',
    name: 'Architecture_Archive.pdf',
    destination: '/Users/nora/Downloads/Research',
    status: 'paused',
    size: 1.2e9,
    progress: 0.47, // 564 MB of 1.2 GB
    avgSpeed: 2.6e6,
    speedLimit: 4e6,
    priority: 'low',
    addedHoursAgo: 26,
    history: { taper: 10 },
  },
  {
    seed: 660001,
    url: 'https://dl.lumenworks.io/builds/Studio_Assets.7z',
    name: 'Studio_Assets.7z',
    destination: HOME,
    status: 'failed',
    size: 1.8e9,
    progress: 0.172, // 310 MB downloaded before the drop
    avgSpeed: 5.1e6,
    error: 'Connection interrupted',
    retries: 1,
    addedHoursAgo: 3.2,
    history: { taper: 10, stall: true },
  },
  {
    seed: 5150,
    url: 'https://cdn.geist-fonts.dev/family/Geist_Font_Family.zip',
    name: 'Geist_Font_Family.zip',
    destination: HOME,
    status: 'completed',
    size: 42.8e6,
    progress: 1,
    avgSpeed: 9.4e6,
    completedMinutesAgo: 214, // 10:42-ish
    addedHoursAgo: 4.1,
  },
  {
    // A stream endpoint: the server reports no content length, so the size
    // stays null and the row shows the indeterminate progress state.
    seed: 770231,
    url: 'http://stream.urbanatlas.fm/sets/Field_Recordings_Vol_3.flac',
    name: 'Field_Recordings_Vol_3.flac',
    destination: HOME,
    status: 'paused',
    size: null,
    progress: 0.62, // ≈ 1.24 GB fetched so far
    avgSpeed: 4.4e6,
    priority: 'low',
    addedHoursAgo: 8.5,
    history: { taper: 10 },
  },
]

export function buildSeedState(now: number): {
  items: DownloadItem[]
  settings: Settings
} {
  const items: DownloadItem[] = SPECS.map((s, i) => {
    const downloaded =
      s.size === null ? Math.round(s.progress * 1e9) : Math.round(s.size * s.progress)
    const filledCount =
      s.size === null ? 0 : Math.floor((downloaded / s.size) * PORTION_COUNT)
    const portions =
      filledCount > 0 && s.avgSpeed > 0
        ? settleTail(seededHistory(s.seed, filledCount, s.avgSpeed), s.avgSpeed)
        : []
    const current = s.status === 'downloading' ? tailAvg(portions, 6) : 0
    // The 60-second speed history. Active rows end at the speed on screen;
    // rows that are not transferring end where they stopped — their final
    // sample falls to zero rather than being flat-lined.
    const speedHistory =
      s.status === 'downloading'
        ? seededSpeedHistory(s.seed, current || s.avgSpeed, { dip: true })
        : s.status === 'queued'
          ? new Array<number>(HISTORY_LENGTH).fill(0)
          : seededSpeedHistory(s.seed, s.avgSpeed, s.history ?? { taper: 10, stall: true })
    const addedAt = now - s.addedHoursAgo * 3600_000
    return {
      id: `seed-${i + 1}`,
      url: s.url,
      name: s.name,
      destination: s.destination,
      status: s.status,
      size: s.size,
      downloaded,
      speed: current,
      speedLimit: s.speedLimit ?? null,
      priority: s.priority ?? 'normal',
      scheduledAt: s.scheduledAt ?? null,
      addedAt,
      completedAt:
        s.status === 'completed' && s.completedMinutesAgo
          ? now - s.completedMinutesAgo * 60_000
          : null,
      error: s.error ?? null,
      resumable: true,
      retries: s.retries ?? 0,
      transient: false,
      connections: s.connections ?? (s.status === 'downloading' ? s.maxConnections ?? 8 : 0),
      maxConnections: s.maxConnections ?? 8,
      portions,
      portionCount: PORTION_COUNT,
      speedHistory,
    }
  })

  const settings: Settings = {
    maxConcurrent: 2, // two running downloads, Design_Resources waits — consistent
    maxConnections: 8,
    speedLimit: null,
    defaultDestination: HOME,
    recentDestinations: [HOME, '/Users/nora/Downloads/Research'],
    autoRetry: true,
    maxRetries: 3,
    showCompletedInQueue: true,
  }

  return { items, settings }
}
