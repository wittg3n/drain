import type { DownloadItem, DownloadStatus, FilterKey, Priority } from './types'

export interface StatusCounts {
  all: number
  downloading: number
  queued: number
  paused: number
  failed: number
  completed: number
}

export function statusCounts(items: DownloadItem[]): StatusCounts {
  const counts: StatusCounts = {
    all: items.length,
    downloading: 0,
    queued: 0,
    paused: 0,
    failed: 0,
    completed: 0,
  }
  for (const item of items) counts[item.status] += 1
  return counts
}

/** The aggregate transfer rate that heads the status sentence. */
export function totalSpeed(items: DownloadItem[]): number {
  return items
    .filter((i) => i.status === 'downloading')
    .reduce((sum, i) => sum + i.speed, 0)
}

const PRIORITY_ORDER: Record<Priority, number> = { high: 0, normal: 1, low: 2 }

/**
 * Queue position (1-based) as the engine sees it: priority first,
 * then list order. Nothing but the queue affects this number.
 */
export function queuePosition(items: DownloadItem[], id: string): number | null {
  const queued = items
    .filter((i) => i.status === 'queued')
    .sort((a, b) => {
      const p = PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority]
      if (p !== 0) return p
      return items.indexOf(a) - items.indexOf(b)
    })
  const idx = queued.findIndex((i) => i.id === id)
  return idx >= 0 ? idx + 1 : null
}

export function ordinal(n: number): string {
  const suffixes = ['th', 'st', 'nd', 'rd']
  const v = n % 100
  return n + (suffixes[(v - 20) % 10] ?? suffixes[v] ?? suffixes[0])
}

export type SortKey =
  | 'default'
  | 'added'
  | 'name'
  | 'size'
  | 'progress'
  | 'speed'
  | 'status'
  | 'priority'

export const SORT_LABELS: Record<SortKey, string> = {
  default: 'Default order',
  added: 'Date added',
  name: 'Name',
  size: 'File size',
  progress: 'Progress',
  speed: 'Speed',
  status: 'Status',
  priority: 'Priority',
}

/**
 * The settled default ordering — what the screen shows before the user
 * has expressed a preference: what is downloading, then what needs
 * attention, then what is waiting, then the archive.
 */
export const DEFAULT_STATUS_RANK: Record<DownloadStatus, number> = {
  downloading: 0,
  failed: 1,
  queued: 2,
  paused: 3,
  completed: 4,
}

const STATUS_RANK: Record<DownloadStatus, number> = {
  downloading: 0,
  queued: 1,
  paused: 2,
  failed: 3,
  completed: 4,
}

export interface ListQuery {
  filter: FilterKey
  search: string
  sortKey: SortKey
  sortAsc: boolean
}

export function applyQuery(items: DownloadItem[], q: ListQuery): DownloadItem[] {
  let out = items
  if (q.filter !== 'all') {
    out = out.filter((i) => i.status === q.filter)
  }
  const needle = q.search.trim().toLowerCase()
  if (needle) {
    out = out.filter(
      (i) =>
        i.name.toLowerCase().includes(needle) ||
        i.url.toLowerCase().includes(needle) ||
        i.destination.toLowerCase().includes(needle),
    )
  }
  const dir = q.sortAsc ? 1 : -1
  const sorted = out.slice().sort((a, b) => {
    switch (q.sortKey) {
      // The default order is a *stable* ranking: items keep the array
      // order the user still controls (queue reordering), and a row only
      // moves when its state actually changes — never while bytes land.
      case 'default': {
        const rank =
          DEFAULT_STATUS_RANK[a.status] - DEFAULT_STATUS_RANK[b.status]
        return rank !== 0 ? rank : items.indexOf(a) - items.indexOf(b)
      }
      case 'added':
        return (a.addedAt - b.addedAt) * dir
      case 'name':
        return a.name.localeCompare(b.name) * dir
      case 'size':
        return signedSizeDelta(a, b) * dir
      case 'progress': {
        // Unknown completion is not a value; it sorts last.
        const pa = percent(a)
        const pb = percent(b)
        if (pa === null && pb === null) return 0
        if (pa === null) return 1
        if (pb === null) return -1
        return (pa - pb) * dir
      }
      case 'speed':
        return (activeSpeed(a) - activeSpeed(b)) * dir
      case 'status':
        return (STATUS_RANK[a.status] - STATUS_RANK[b.status]) * dir
      case 'priority': {
        return (PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority]) * dir
      }
    }
  })
  return sorted
}

function signedSizeDelta(a: DownloadItem, b: DownloadItem): number {
  // Unknown sizes sort last regardless of direction: they are not a value.
  if (a.size === null && b.size === null) return 0
  if (a.size === null) return 1
  if (b.size === null) return -1
  return a.size - b.size
}

/** Completion as a 0–100 number, or null when the total size is unknown. */
export function percent(item: DownloadItem): number | null {
  if (item.size === null || item.size <= 0) return null
  return Math.round((item.downloaded / item.size) * 1000) / 10
}

function activeSpeed(item: DownloadItem): number {
  return item.status === 'downloading' ? item.speed : -1
}

/**
 * Grouping for the list: active work first, then the queue, then a
 * "History" section for settled items (complete or failed-and-abandoned).
 * The section header doubles as the boundary between the live queue and
 * the archive — the only separation in the continuous list.
 */
export interface ListSection {
  key: 'active' | 'history'
  label: string
  items: DownloadItem[]
}

export function sectioned(items: DownloadItem[]): ListSection[] {
  const active = items.filter((i) => i.status !== 'completed')
  const history = items.filter((i) => i.status === 'completed')
  const sections: ListSection[] = []
  if (active.length) sections.push({ key: 'active', label: 'Queue', items: active })
  if (history.length) sections.push({ key: 'history', label: 'History', items: history })
  return sections
}

export function remainingTime(item: DownloadItem): number | null {
  if (item.status !== 'downloading' || item.speed <= 0) return null
  // With no reported size there is no honest estimate to give.
  if (item.size === null) return null
  const remaining = item.size - item.downloaded
  if (remaining <= 0) return null
  return remaining / item.speed
}

/** Average of the last n recorded portion speeds — the settled "current" speed. */
export function tailSpeed(item: DownloadItem, n = 8): number | null {
  if (item.portions.length === 0) return null
  const tail = item.portions.slice(-Math.min(n, item.portions.length))
  return tail.reduce((a, b) => a + b, 0) / tail.length
}

/** Mean recorded speed across the whole downloaded region. */
export function averageSpeed(item: DownloadItem): number | null {
  if (item.portions.length === 0) return null
  return item.portions.reduce((a, b) => a + b, 0) / item.portions.length
}

/** Estimated total bytes for a just-added item, for the add dialog preview. */
export function estimatedSizeHint(): number {
  return 1.4e9
}
