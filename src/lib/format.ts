/*
  Formatting is presentation-only, but it is shared between the row and
  the expanded composition, so it lives here. All engines (simulated or
  real) produce plain numbers in bytes and bytes/second.
*/

/** Format a byte count. `null` means the server reported no size. */
export function formatBytes(n: number | null, digits?: number): string {
  if (n === null || !Number.isFinite(n) || n <= 0) return n === null ? 'unknown' : '0 B'
  const kB = 1000
  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  const i = Math.min(units.length - 1, Math.floor(Math.log(n) / Math.log(kB)))
  const v = n / Math.pow(kB, i)
  const d =
    digits !== undefined
      ? digits
      : i === 0
        ? 0
        : v >= 100
          ? 0
          : v >= 10
            ? 1
            : 2
  return `${v.toFixed(d)} ${units[i]}`
}

export function formatSpeed(bps: number): string {
  if (!Number.isFinite(bps) || bps <= 0) return '—'
  const kB = 1000
  const units = ['B/s', 'KB/s', 'MB/s', 'GB/s']
  const i = Math.min(units.length - 1, Math.floor(Math.log(bps) / Math.log(kB)))
  const v = bps / Math.pow(kB, i)
  const d = v >= 100 ? 0 : 1
  return `${v.toFixed(d)} ${units[i]}`
}

export function formatPct(p: number): string {
  if (p <= 0) return '0%'
  if (p >= 100) return '100%'
  if (p < 10) return `${p.toFixed(1)}%`
  return `${Math.floor(p)}%`
}

export function formatEta(seconds: number | null): string {
  if (seconds === null || !Number.isFinite(seconds)) return '—'
  const s = Math.max(0, Math.round(seconds))
  if (s < 60) return `${s}s left`
  const m = Math.floor(s / 60)
  if (m < 60) return `${m} min left`
  const h = Math.floor(m / 60)
  const rm = m % 60
  if (h < 24) return rm > 0 ? `${h}h ${rm}m left` : `${h}h left`
  return `${Math.floor(h / 24)}d left`
}

export function formatClock(ts: number): string {
  const d = new Date(ts)
  const h = d.getHours()
  const m = d.getMinutes()
  return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}`
}

export function formatDateTime(ts: number): string {
  const d = new Date(ts)
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
  return `${months[d.getMonth()]} ${d.getDate()}, ${formatClock(ts)}`
}

export function formatDay(ts: number): string {
  const d = new Date(ts)
  const today = new Date()
  const isToday =
    d.getFullYear() === today.getFullYear() &&
    d.getMonth() === today.getMonth() &&
    d.getDate() === today.getDate()
  if (isToday) return 'Today'
  const yesterday = new Date(today.getTime() - 86400000)
  const isYesterday =
    d.getFullYear() === yesterday.getFullYear() &&
    d.getMonth() === yesterday.getMonth() &&
    d.getDate() === yesterday.getDate()
  if (isYesterday) return 'Yesterday'
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
  return `${months[d.getMonth()]} ${d.getDate()}`
}

export function fileTypeFromName(name: string): string {
  const i = name.lastIndexOf('.')
  if (i <= 0 || i === name.length - 1) return 'file'
  return name.slice(i + 1).toLowerCase()
}

export function hostFromUrl(url: string): string {
  try {
    const u = new URL(url)
    return u.hostname.replace(/^www\./, '')
  } catch {
    return 'unknown source'
  }
}

/** Parse a user-entered speed limit: "4 MB", "2.5MB", "500KB", "1200". Returns bytes/s or null. */
export function parseSpeedLimit(text: string): number | null {
  const t = text.trim().replace(/\s+/g, '').toLowerCase()
  if (!t) return null
  const m = t.match(/^([0-9]*\.?[0-9]+)\s*(b|kb|mb|gb)?(?:\/s)?$/)
  if (!m) return null
  const v = parseFloat(m[1])
  if (!Number.isFinite(v) || v <= 0) return null
  const unit = m[2] ?? 'mb'
  const mult = unit === 'b' ? 1 : unit === 'kb' ? 1000 : unit === 'gb' ? 1e9 : 1e6
  return v * mult
}

/** Simple sequence distance (Smith–Waterman) for near-duplicate detection. */
export function nameSimilarity(a: string, b: string): number {
  const la = a.toLowerCase()
  const lb = b.toLowerCase()
  if (la === lb) return 1
  if (Math.min(la.length, lb.length) === 0) return 0
  const rows = la.length + 1
  const cols = lb.length + 1
  const d = new Float32Array(rows * cols)
  for (let i = 0; i < rows; i++) d[i * cols] = i
  for (let j = 0; j < cols; j++) d[j] = j
  for (let i = 1; i < rows; i++) {
    for (let j = 1; j < cols; j++) {
      const cost = la[i - 1] === lb[j - 1] ? 0 : 1
      d[i * cols + j] = Math.min(
        d[(i - 1) * cols + j] + 1,
        d[i * cols + j - 1] + 1,
        d[(i - 1) * cols + j - 1] + cost,
      )
    }
  }
  const dist = d[rows * cols - 1]
  return 1 - dist / Math.max(la.length, lb.length)
}

/** A collision-free download name: adds " (2)", " (3)" in the Finder manner. */
export function dedupeName(name: string, taken: ReadonlySet<string>): string {
  if (!taken.has(name.toLowerCase())) return name
  const dot = name.lastIndexOf('.')
  const base = dot > 0 ? name.slice(0, dot) : name
  const ext = dot > 0 ? name.slice(dot) : ''
  for (let i = 2; i < 10000; i++) {
    const candidate = `${base} (${i})${ext}`
    if (!taken.has(candidate.toLowerCase())) return candidate
  }
  return `${base} (${Date.now()})${ext}`
}
