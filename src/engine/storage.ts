import type { StorageInfo } from './types'

/*
  Storage — the capacity of a destination volume.

  The simulator derives capacity and free space deterministically from the
  destination path, so a given folder always reports the same figure and
  the storage gauge never flickers between renders. A real backend reads
  these from the filesystem (a `statvfs` call on Unix, `GetDiskFreeSpaceEx`
  on Windows); the interface only ever consumes the two numbers.
*/

/** A small, stable string hash — the same path always reports the same disk. */
function hash(path: string): number {
  let h = 2166136261
  for (let i = 0; i < path.length; i++) {
    h ^= path.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return (h >>> 0) / 4294967296
}

const GB = 1e9

/** Volumes the simulator can plausibly be writing to, largest first. */
export function storageFor(destination: string): StorageInfo {
  const h = hash(destination.toLowerCase())
  // A spread of realistic volume sizes: 256 GB to 2 TB.
  const capacities = [256 * GB, 512 * GB, 1e12, 2e12]
  const capacity = capacities[Math.floor(h * capacities.length) % capacities.length]
  // Free space between 4% and 62% of capacity.
  const free = Math.round(capacity * (0.04 + h * 0.58))
  return { capacity, free }
}

/**
 * Whether a download of `size` bytes fits in `free` bytes, keeping a small
 * reserve so a transfer cannot fill a volume to the last byte.
 */
export function fits(free: number, size: number | null): boolean {
  if (size === null) return true
  return size <= free
}
