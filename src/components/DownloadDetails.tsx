import * as React from 'react'
import { ChevronDown, Copy, FolderOpen, PanelsTopLeft } from 'lucide-react'
import { TransferSpeedGraph } from '@/components/TransferSpeedGraph'
import {
  Menu,
  MenuContent,
  MenuItem,
  MenuLabel,
  MenuTrigger,
} from '@/components/ui/menu'
import { useUi } from '@/components/uiStore'
import { useEngine } from '@/engine/useEngine'
import { formatSpeed, hostFromUrl } from '@/lib/format'
import type { DownloadItem } from '@/engine/types'
import { cn } from '@/lib/utils'

/*
  DownloadDetails — the expanded half of a download.

  A two-column layout under the row that is already on screen: the
  transfer-speed history on the left, the download's properties on the
  right, separated by a subtle vertical hairline. At narrower window
  widths the properties stack beneath the chart.

  This section carries additional information only. The filename, icon,
  size, percentage, speed, remaining time and primary actions all live in
  the row above and are never repeated here.
*/

const SPEED_LIMITS: { label: string; value: number | null }[] = [
  { label: 'Unlimited', value: null },
  { label: '8 MB/s', value: 8e6 },
  { label: '4 MB/s', value: 4e6 },
  { label: '2 MB/s', value: 2e6 },
  { label: '1 MB/s', value: 1e6 },
  { label: '500 KB/s', value: 5e5 },
]

export function DownloadDetails({ item, graphSeconds }: { item: DownloadItem; graphSeconds?: number }) {
  const ui = useUi()
  return (
    <div
      className="av-details-grid grid w-full min-w-0 max-w-full items-stretch gap-x-0 px-7 pb-6 pt-1"
      style={{ gridTemplateColumns: 'minmax(0, 3fr) 1px minmax(0, 2fr)' }}
    >
      {/* LEFT (≈60%) — historical transfer speed */}
      <div className="av-details-chart min-w-0 pr-8">
        <TransferSpeedGraph item={item} seconds={graphSeconds} />
        {!graphSeconds && <button type="button" className="mt-4 flex items-center gap-2 text-[13px] text-fg-soft hover:text-fg"
          onClick={() => ui.dispatch({ type: 'openDialog', dialog: { kind: 'transfer', id: item.id } })}>
          <PanelsTopLeft className="size-4" /> Download window
        </button>}
      </div>

      <span aria-hidden className="av-details-rule w-px self-stretch bg-ln-900" />

      {/* RIGHT (≈40%) — download properties */}
      <div className="av-details-props flex min-w-0 flex-col justify-center gap-5 pl-8">
        <Property label="Source">
          <span className="flex min-w-0 items-center gap-2">
            <span className="truncate text-[14px] text-fg" title={item.url}>
              {hostFromUrl(item.url)}
            </span>
            <CopyLinkButton url={item.url} />
          </span>
        </Property>

        <Property label="Save to">
          <DestinationValue item={item} />
        </Property>

        <Property label="Connections">
          <span className="numeric text-[14px] text-fg">
            {item.status === 'downloading' || item.status === 'paused'
              ? `${item.connections} of ${item.maxConnections}`
              : `up to ${item.maxConnections}`}
          </span>
        </Property>

        <Property label="Speed limit">
          <SpeedLimitValue item={item} />
        </Property>
      </div>
    </div>
  )
}

function Property({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex min-w-0 items-baseline gap-4">
      <span className="w-[92px] shrink-0 text-[13px] text-fg-mute">{label}</span>
      <span className="flex min-w-0 flex-1 items-center">{children}</span>
    </div>
  )
}

/** Copies the original download URL. */
function CopyLinkButton({ url }: { url: string }) {
  const ui = useUi()
  const [copied, setCopied] = React.useState(false)

  return (
    <button
      type="button"
      aria-label="Copy source URL"
      title="Copy source URL"
      onClick={(e) => {
        e.stopPropagation()
        navigator.clipboard?.writeText(url).then(
          () => {
            setCopied(true)
            window.setTimeout(() => setCopied(false), 1400)
          },
          () => ui.toast({ title: 'Could not copy link' }),
        )
      }}
      className={cn(
        'shrink-0 rounded-[4px] p-1 transition-colors duration-hover ease-out',
        copied ? 'text-fg' : 'text-fg-mute hover:text-fg',
      )}
    >
      <Copy className="size-3.5" strokeWidth={1.75} />
    </button>
  )
}

/** The destination, with a control that opens the destination folder. */
function DestinationValue({ item }: { item: DownloadItem }) {
  const ui = useUi()
  const parts = item.destination.split(/[\\/]/).filter(Boolean)
  const tail = parts.slice(-2)

  return (
    <span className="flex min-w-0 items-center gap-2">
      <span className="truncate text-[14px] text-fg" title={item.destination}>
        {tail.map((p, i) => (
          <React.Fragment key={`${p}-${i}`}>
            {i > 0 && <span className="px-1.5 text-fg-faint">/</span>}
            {p}
          </React.Fragment>
        ))}
      </span>
      <button
        type="button"
        aria-label="Open destination folder"
        title="Open destination folder"
        onClick={(e) => {
          e.stopPropagation()
          ui.toast({ title: 'Revealing in folder', detail: item.destination })
        }}
        className="shrink-0 rounded-[4px] p-1 text-fg-mute transition-colors duration-hover ease-out hover:text-fg"
      >
        <FolderOpen className="size-3.5" strokeWidth={1.75} />
      </button>
    </span>
  )
}

/** The speed limit as a compact dropdown of common limits. */
function SpeedLimitValue({ item }: { item: DownloadItem }) {
  const engine = useEngine()
  return (
    <Menu>
      <MenuTrigger asChild>
        <button
          type="button"
          onClick={(e) => e.stopPropagation()}
          className="flex items-center gap-1.5 rounded-[4px] text-[14px] text-fg transition-colors duration-hover ease-out hover:text-white"
        >
          <span className="numeric">
            {item.speedLimit ? formatSpeed(item.speedLimit) : 'Unlimited'}
          </span>
          <ChevronDown className="size-3.5 text-fg-mute" strokeWidth={1.75} />
        </button>
      </MenuTrigger>
      <MenuContent align="start" onClick={(e) => e.stopPropagation()} className="min-w-[172px]">
        <MenuLabel>Speed limit</MenuLabel>
        {SPEED_LIMITS.map((l) => (
          <MenuItem
            key={l.label}
            onSelect={() => engine.dispatch({ type: 'setSpeedLimit', id: item.id, limit: l.value })}
          >
            <span className="w-3.5 text-center font-mono text-[10px]">
              {item.speedLimit === l.value ? '●' : ''}
            </span>
            {l.label}
          </MenuItem>
        ))}
      </MenuContent>
    </Menu>
  )
}
