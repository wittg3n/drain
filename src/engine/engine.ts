import { buildSeedState } from './seed'
import {
  HISTORY_LENGTH,
  PORTION_COUNT,
  type AddDownloadOptions,
  type DownloadEngine,
  type DownloadItem,
  type EngineAction,
  type EngineSnapshot,
  type Settings,
} from './types'
import { dedupeName, fileTypeFromName, hostFromUrl } from '@/lib/format'

/*
  SimulatedDownloadEngine — a complete, self-contained download engine
  with believable transfer behavior. It is deliberately React-free and
  side-effect-free apart from an internal clock; the React layer drives
  it with explicit 'tick' actions.

  To connect a real backend, replace this class with one that maps
  dispatch() to Tauri commands and pushes snapshots from Rust events.
  The engine's vocabulary (see EngineAction in types.ts) is the whole
  contract.
*/

let uid = 0
const nextId = () => `dl-${++uid}`

interface InternalFields {
  /** Characteristic base speed the connection wanders around. */
  base: number
  /** Slow anchor the base speed wanders around (keeps the drift bounded). */
  anchor: number
  /** When set, the item is in a transient retry wait until this epoch ms. */
  retryAt: number | null
  /** Epoch ms when the current run started (for the connection-start ramp). */
  runStarted: number
}

const QUEUE_PRIORITY_ORDER: Record<DownloadItem['priority'], number> = {
  high: 0,
  normal: 1,
  low: 2,
}

export class SimulatedDownloadEngine implements DownloadEngine {
  private items: DownloadItem[]
  private settings: Settings
  private listeners = new Set<() => void>()
  private snapshot: EngineSnapshot
  private now: number
  private internal = new Map<string, InternalFields>()
  private disposed = false

  constructor(now = Date.now()) {
    this.now = now
    const seed = buildSeedState(now)
    this.items = seed.items
    this.settings = seed.settings
    for (const item of this.items) {
      const base = Math.max(
        item.speed,
        item.portions.length
          ? item.portions.reduce((a, b) => a + b, 0) / item.portions.length
          : 6e6,
      )
      this.internal.set(item.id, {
        base,
        anchor: base,
        retryAt: null,
        runStarted: now,
      })
    }
    this.snapshot = { items: this.items, settings: this.settings, now }
  }

  // ---- DownloadEngine contract -------------------------------------------

  getSnapshot = (): EngineSnapshot => this.snapshot

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  dispose = (): void => {
    this.disposed = true
    this.listeners.clear()
  }

  dispatch = (action: EngineAction): void => {
    if (this.disposed) return
    switch (action.type) {
      case 'tick':
        this.tick(action.dtMs)
        break
      case 'add':
        this.addDownloads(action.urls, action.options)
        break
      case 'completion':
        this.mutateItem(action.id, item => {
          item.closeWhenDone = action.closeWhenDone
          item.notifyWhenDone = action.notifyWhenDone
        })
        return this.publish()
      case 'pause':
        this.mutateItem(action.id, (item) => {
          if (item.status === 'downloading' || item.status === 'queued') {
            item.status = 'paused'
            item.speed = 0
          }
          this.internalOf(item).retryAt = null
          item.transient = false
        })
        return this.publish()
      case 'startNow':
        this.mutateItem(action.id, item => { item.scheduledAt = null })
        return this.dispatch({ type: 'resume', id: action.id })
      case 'resume':
        // An explicit Resume (or Start on a queued row) is a user
        // instruction, not a queue event: the item begins transferring
        // immediately rather than waiting for a concurrency slot. A
        // future schedule is respected — Resume never jumps a schedule.
        this.mutateItem(action.id, (item) => {
          const schedulable = item.scheduledAt === null || item.scheduledAt <= this.now
          if ((item.status === 'paused' || item.status === 'queued') && schedulable) {
            item.status = 'downloading'
            item.scheduledAt = null
            item.transient = false
            const f = this.internalOf(item)
            f.runStarted = this.now
            f.retryAt = null
          }
        })
        this.promote()
        return this.publish()
      case 'cancel':
        this.items = this.items.filter((i) => i.id !== action.id)
        this.internal.delete(action.id)
        this.promote()
        return this.publish()
      case 'retry':
        this.mutateItem(action.id, (item) => {
          if (item.status === 'failed') {
            item.status = 'queued'
            item.error = null
            item.speed = 0
          }
        })
        this.promote()
        return this.publish()
      case 'pauseAll':
        for (const item of this.items) {
          if (item.status === 'downloading' || item.status === 'queued') {
            item.status = 'paused'
            item.speed = 0
            item.transient = false
            this.internalOf(item).retryAt = null
          }
        }
        return this.publish()
      case 'resumeAll':
        for (const item of this.items) {
          if (item.status === 'paused') item.status = 'queued'
        }
        this.promote()
        return this.publish()
      case 'reorderQueue':
        this.reorderQueue(action.id, action.beforeId)
        return this.publish()
      case 'setPriority':
        this.mutateItem(action.id, (item) => {
          item.priority = action.priority
        })
        this.promote()
        return this.publish()
      case 'setSpeedLimit':
        this.mutateItem(action.id, (item) => {
          item.speedLimit = action.limit
          if (action.limit) item.speed = Math.min(item.speed, action.limit)
        })
        return this.publish()
      case 'rename':
        this.rename(action.id, action.name)
        return this.publish()
      case 'setDestination':
        this.mutateItem(action.id, (item) => {
          item.destination = action.destination
        })
        return this.publish()
      case 'removeFromHistory':
        this.items = this.items.filter((i) => i.id !== action.id)
        this.internal.delete(action.id)
        this.promote()
        return this.publish()
      case 'clearCompleted':
        this.items = this.items.filter((i) => i.status !== 'completed')
        return this.publish()
      case 'updateSettings':
        this.applySettings(action.patch)
        return this.publish()
      case 'simulateConnectionLoss':
        this.mutateItem(action.id, (item) => {
          if (item.status === 'downloading') {
            item.transient = true
            item.speed = 0
            this.internalOf(item).retryAt = this.now + 2600
          }
        })
        return this.publish()
    }
  }

  // ---- internals ---------------------------------------------------------

  private internalOf(item: DownloadItem): InternalFields {
    let f = this.internal.get(item.id)
    if (!f) {
      f = { base: 6e6, anchor: 6e6, retryAt: null, runStarted: this.now }
      this.internal.set(item.id, f)
    }
    return f
  }

  private mutateItem(id: string, fn: (item: DownloadItem) => void) {
    const item = this.items.find((i) => i.id === id)
    if (item) fn(item)
  }

  private publish() {
    if (this.disposed) return
    // Structural sharing: rebuild the snapshot envelope; item objects are
    // mutated in place but React consumers read `snapshot` identity, so a
    // re-render is triggered by this fresh envelope.
    for (const item of this.items) {
      item.connections = item.status === 'downloading' && !item.transient ? item.maxConnections : 0
    }
    this.snapshot = { items: this.items, settings: this.settings, now: this.now }
    for (const l of this.listeners) l()
  }

  private running(): DownloadItem[] {
    return this.items.filter((i) => i.status === 'downloading')
  }

  private queued(): DownloadItem[] {
    // Queue order: user-arranged array order, then priority. Scheduled
    // items keep their position but are gated by time in promote().
    return this.items
      .filter((i) => i.status === 'queued')
      .sort((a, b) => {
        const p = QUEUE_PRIORITY_ORDER[a.priority] - QUEUE_PRIORITY_ORDER[b.priority]
        if (p !== 0) return p
        return this.items.indexOf(a) - this.items.indexOf(b)
      })
  }

  /** Fill every free concurrency slot from the queue (respecting schedules). */
  private promote() {
    let slots = this.settings.maxConcurrent - this.running().length
    if (slots <= 0) return
    for (const item of this.queued()) {
      if (slots <= 0) break
      if (item.scheduledAt !== null && item.scheduledAt > this.now) continue
      item.status = 'downloading'
      item.connections = item.maxConnections
      if (item.scheduledAt !== null && item.scheduledAt <= this.now) item.scheduledAt = null
      item.transient = false
      const f = this.internalOf(item)
      f.runStarted = this.now
      f.retryAt = null
      slots--
    }
  }

  private reorderQueue(id: string, beforeId: string | null) {
    const from = this.items.findIndex((i) => i.id === id)
    if (from < 0) return
    const item = this.items[from]
    if (item.status !== 'queued' || item.scheduledAt !== null) return
    this.items.splice(from, 1)
    if (beforeId === null) {
      this.items.push(item)
    } else {
      let to = this.items.findIndex((i) => i.id === beforeId)
      if (to < 0) to = this.items.length
      this.items.splice(to, 0, item)
    }
  }

  private rename(id: string, rawName: string) {
    const item = this.items.find((i) => i.id === id)
    if (!item) return
    const clean = sanitizeName(rawName)
    if (!clean) return
    const taken = new Set(
      this.items.filter((i) => i.id !== id).map((i) => i.name.toLowerCase()),
    )
    item.name = dedupeName(clean, taken)
  }

  private applySettings(patch: Partial<Settings>) {
    Object.assign(this.settings, patch)
    if (
      patch.maxConcurrent !== undefined &&
      this.running().length > this.settings.maxConcurrent
    ) {
      const running = this.running()
      // Demote the most recently started runs first.
      const excess = running
        .slice()
        .sort(
          (a, b) =>
            (this.internalOf(b).runStarted ?? 0) - (this.internalOf(a).runStarted ?? 0),
        )
        .slice(0, running.length - this.settings.maxConcurrent)
      for (const item of excess) {
        item.status = 'queued'
        item.speed = 0
      }
    }
    if (patch.maxConcurrent !== undefined || patch.speedLimit !== undefined) {
      this.promote()
    }
  }

  private addDownloads(urls: string[], options: AddDownloadOptions) {
    const destination = options.destination ?? this.settings.defaultDestination
    const inFolder = this.items.filter(item => item.destination.toLowerCase() === destination.toLowerCase())
    const taken = new Set(inFolder.map(item => item.name.toLowerCase()))
    let first = true
    for (const url of urls) {
      const parsed = probeUrl(url)
      if (!parsed) continue
      const baseName = urls.length === 1 && options.customName
        ? sanitizeName(options.customName) || parsed.name : parsed.name
      const key = baseName.toLowerCase()
      if (taken.has(key) && options.conflict === 'skip') continue
      // Only a completed simulation may be replaced. Never discard an active job.
      const existing = inFolder.find(item => item.name.toLowerCase() === key)
      if (existing?.status === 'completed' && options.conflict === 'overwrite' && this.items.includes(existing)) {
        this.items = this.items.filter(item => item !== existing)
        this.internal.delete(existing.id)
        taken.delete(key)
      }
      const name = dedupeName(baseName, taken)
      taken.add(name.toLowerCase())
      const size = options.sizeHint === undefined ? parsed.size : options.sizeHint
      const base = 3.5e6 + Math.random() * 9e6
      // Explicit Start follows the same rule as Start on a queued row.
      // Remaining batch entries wait for available slots.
      const start = first && options.startImmediately && !options.scheduledAt
      first = false
      const maxConnections = parsed.resumable ? options.maxConnections ?? this.settings.maxConnections : 1
      const item: DownloadItem = {
        id: nextId(),
        category: options.category,
        description: options.description,
        notifyWhenDone: true,
        url,
        name,
        destination,
        status: start ? 'downloading' : options.scheduledAt
          ? 'queued'
          : options.startImmediately === false
            ? 'paused'
            : 'queued',
        size,
        downloaded: 0,
        speed: 0,
        speedLimit: options.speedLimit ?? null,
        priority: options.priority ?? 'normal',
        scheduledAt: options.scheduledAt ?? null,
        addedAt: this.now,
        completedAt: null,
        error: null,
        resumable: parsed.resumable,
        retries: 0,
        transient: false,
        connections: start ? maxConnections : 0,
        maxConnections,
        portions: [],
        portionCount: PORTION_COUNT,
        speedHistory: [],
      }
      this.items.push(item)
      this.internal.set(item.id, {
        base,
        anchor: base,
        retryAt: null,
        runStarted: this.now,
      })
      this.rememberDestination(destination)
    }
    this.promote()
    this.publish()
  }

  /** Keep the most recently used destinations, newest first. */
  private rememberDestination(destination: string) {
    const list = this.settings.recentDestinations.filter((d) => d !== destination)
    list.unshift(destination)
    this.settings.recentDestinations = list.slice(0, 5)
  }

  /** One simulation step. dtMs is the wall-clock delta since the last tick. */
  private tick(dtMs: number) {
    const dt = Math.min(Math.max(dtMs, 0), 500) / 1000 // clamp to 0.5 s max
    this.now += Math.min(Math.max(dtMs, 0), 500)
    if (dt <= 0) {
      this.publish()
      return
    }

    // 1. Volume compression to respect the global speed limit.
    const running = this.running()
    const effective = running.map((item) => {
      const f = this.internalOf(item)
      const target = Math.min(f.base, item.speedLimit ?? Infinity)
      // connection-start ramp
      const runAge = (this.now - f.runStarted) / 1000
      const ramp = runAge < 2.5 ? 0.25 + 0.75 * (runAge / 2.5) : 1
      return target * ramp
    })
    let factor = 1
    if (this.settings.speedLimit && this.settings.speedLimit > 0) {
      const sum = effective.reduce((a, b) => a + b, 0)
      if (sum > this.settings.speedLimit) factor = this.settings.speedLimit / sum
    }

    for (let i = 0; i < running.length; i++) {
      const item = running[i]
      const f = this.internalOf(item)
      // One speed sample per tick — the 60-second history the expanded
      // graph draws from. Recorded here, before any branch, so a stall,
      // a retry wait and a normal advance are all represented as the
      // transfer rate that was actually observed.
      pushSpeedSample(item)

      // transient retry wait
      if (f.retryAt !== null) {
        if (this.now >= f.retryAt) {
          f.retryAt = null
          item.transient = false
          f.runStarted = this.now
          item.retries += 1
        }
        item.speed = 0
        continue
      }

      // wander the characteristic base speed around a slow anchor
      f.base += (Math.random() - 0.5) * dt * f.anchor * 0.35
      f.base += (f.anchor - f.base) * Math.min(1, dt * 0.12) // pull toward anchor
      f.base = clamp(f.base, f.anchor * 0.45, f.anchor * 1.9)
      // ease the displayed speed toward the target (no jitter)
      const target = effective[i] * factor
      item.speed = item.speed === 0 ? target * 0.5 : item.speed * 0.82 + target * 0.18

      if (item.speedLimit !== null) item.speed = Math.min(item.speed, item.speedLimit)
      if (factor < 1) item.speed = Math.min(item.speed, target)

      // rare unsolicited connection loss
      const lossRate = dt / 95 // ≈ one event per 95 s per active download
      if (Math.random() < lossRate) {
        if (this.settings.autoRetry && item.retries < this.settings.maxRetries) {
          item.transient = true
          item.speed = 0
          f.retryAt = this.now + 2200 + Math.random() * 2600
          continue
        } else {
          item.status = 'failed'
          item.error = 'Connection interrupted'
          item.speed = 0
          continue
        }
      }

      // advance
      const advance = item.speed * dt
      const prev = item.downloaded

      if (item.size === null) {
        // Unknown content length: transfer proceeds and the interface
        // shows downloaded bytes with an indeterminate progress state.
        // A size can be learned mid-flight if the engine reports one.
        item.downloaded = prev + advance
        // report the connection usage for this run
        item.connections = item.transient ? 0 : item.maxConnections
        continue
      }

      item.downloaded = Math.min(item.size, item.downloaded + advance)

      // record portion boundaries crossed this tick
      const portionSize = item.size / item.portionCount
      const from = Math.floor(prev / portionSize)
      const to = Math.floor(item.downloaded / portionSize)
      if (to > from) {
        const sampleSpeed = item.speed
        for (let k = from; k < Math.min(to, item.portionCount); k++) {
          if (k === item.portions.length) item.portions.push(sampleSpeed)
          else if (k < item.portions.length) item.portions[k] = sampleSpeed
        }
      }

      item.connections = item.transient ? 0 : item.maxConnections

      if (item.downloaded >= item.size) {
        item.downloaded = item.size
        item.status = 'completed'
        item.completedAt = this.now
        item.speed = 0
        item.connections = 0
        // fill the visualization to the end
        while (item.portions.length < item.portionCount) {
          item.portions.push(
            item.portions.length ? item.portions[item.portions.length - 1] : f.base,
          )
        }
      }
    }

    // 2. Scheduled items whose time has arrived; queue promotion for open slots.
    this.promote()
    this.publish()
  }
}

function clamp(v: number, lo: number, hi: number) {
  return Math.min(Math.max(v, lo), hi > lo ? hi : lo)
}

/** Append one transfer sample and keep only the last 60 seconds. */
function pushSpeedSample(item: DownloadItem) {
  // The graph uses the array identity to detect a fresh sample.
  item.speedHistory = [...item.speedHistory.slice(1 - HISTORY_LENGTH), item.speed]
}

export function sanitizeName(raw: string): string {
  return raw
    .replace(/[\\/:*?"<>|]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

export interface ParsedUrl {
  suggestedName: string
  sizeHint: number | null
  /** The URL itself declares no content length (e.g. a stream endpoint). */
  unknownSize: boolean
}

/** Best-effort file name from a URL. Sizes are unknown until a HEAD request. */
export function parseUrl(raw: string): ParsedUrl | null {
  const trimmed = raw.trim()
  if (!trimmed) return null
  let href = trimmed
  if (!/^https?:\/\//i.test(href)) {
    if (/^[\w.-]+\.[a-z]{2,}/i.test(href)) href = `https://${href}`
    else return null
  }
  try {
    const u = new URL(href)
    const last = u.pathname.split('/').filter(Boolean).pop() ?? ''
    let name = decodeURIComponent(last)
    if (!name || name.indexOf('.') === -1) {
      const type = fileTypeFromName(name || '')
      name = name ? `${name}.bin` : `${u.hostname.replace(/^www\./, '')}.bin`
    }
    name = sanitizeName(name)
    if (!name) return null
    // A HEAD request would fill sizeHint; a real engine reports null there
    // when the response carries no Content-Length.
    return { suggestedName: name, sizeHint: null, unknownSize: false }
  } catch {
    return null
  }
}

export function isLikelyUrl(text: string): boolean {
  return parseUrl(text) !== null
}

/*
  Metadata probe — what a HEAD request would tell us before the transfer
  starts. In the simulator the answer is derived deterministically from the
  URL, so the same link always reports the same size and the dialog never
  shows a figure that changes under the user. A URL whose endpoint declares
  no content length reports `size: null` rather than a guess; the interface
  renders its unknown-size state instead of inventing a number.

  A real backend replaces this with a HEAD/GET probe over the same engine
  seam — the dialog consumes the shape, not the source.
*/
export interface UrlMetadata {
  name: string
  size: number | null
  resumable: boolean
}

export function probeUrl(url: string, suggestedName?: string): UrlMetadata | null {
  const parsed = parseUrl(url)
  if (!parsed) return null
  const name = suggestedName?.trim() || parsed.suggestedName

  // Stream endpoints and anything under a /stream/ or /live/ path carry no
  // Content-Length; the simulator honours that rather than fabricating one.
  const streaming = /(^|\/)(stream|live|hls|dash)(\/|$)/i.test(url)

  let h = 2166136261
  for (let i = 0; i < url.length; i++) {
    h ^= url.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  const r = (h >>> 0) / 4294967296

  const size = streaming || parsed.unknownSize ? null : Math.round((80e6 + r * 4.4e9) / 1e4) * 1e4
  return { name, size, resumable: !streaming }
}

export function extractUrls(text: string): string[] {
  return text
    .split(/[\s\n]+/)
    .map((t) => t.trim())
    .filter((t) => t.length > 0 && isLikelyUrl(t))
}

export { hostFromUrl }
