import { AlertTriangle } from 'lucide-react'
import { storageFor } from '@/engine/storage'
import { formatBytes } from '@/lib/format'
import { cn } from '@/lib/utils'

/*
  StorageIndicator — free space on the destination volume.

  A thin monochromatic gauge beside the figure it represents. When the
  requested file will not fit, the shortfall is stated inline in the
  restrained error red and the caller is expected to block the download;
  a disruptive error dialog would be worse than the sentence itself.

  Capacity comes from the selected drive, recomputed whenever the
  destination changes.
*/

export function StorageIndicator({
  destination,
  required,
  className,
}: {
  destination: string
  /** Bytes the pending download needs, or null when the size is unknown. */
  required: number | null
  className?: string
}) {
  const { capacity, free } = storageFor(destination)
  const shortfall = required !== null && required > free ? required - free : 0
  const insufficient = shortfall > 0

  const freeFraction = capacity > 0 ? Math.min(1, Math.max(0, free / capacity)) : 0

  return (
    <div className={cn('mt-3 flex items-center gap-3', className)}>
      {/* the gauge: total capacity as track, free space as fill */}
      <span
        aria-hidden
        className="relative block h-[3px] w-[120px] shrink-0 overflow-hidden rounded-[1px] bg-[#2a2a2a]"
      >
        <span
          className="absolute inset-y-0 left-0 bg-[#8a8a8a]"
          style={{ width: `${freeFraction * 100}%` }}
        />
      </span>

      <span
        className={cn(
          'numeric text-[13px] leading-none',
          insufficient ? 'text-fg-error' : 'text-fg-mute',
        )}
      >
        {formatBytes(free)} free
        {insufficient && (
          <>
            <span className="px-2 text-fg-faint">·</span>
            <span className="text-fg-error">
              {formatBytes(shortfall)} more needed
            </span>
          </>
        )}
      </span>

      {insufficient && (
        <AlertTriangle className="size-3.5 shrink-0 text-fg-error" strokeWidth={1.75} />
      )}
    </div>
  )
}
