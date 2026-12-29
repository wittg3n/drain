import * as React from 'react'
import { memo, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import {
  AlertTriangle,
  Check,
  ChevronDown,
  GripVertical,
  MoreHorizontal,
  PanelsTopLeft,
  Pause,
  Play,
  RotateCw,
  FolderOpen,
} from 'lucide-react'
import { SegmentedProgress } from '@/components/SegmentedProgress'
import { FileTypeIcon } from '@/components/FileTypeIcon'
import { DownloadDetails } from '@/components/DownloadDetails'
import { Button } from '@/components/ui/button'
import {
  Menu,
  MenuContent,
  MenuItem,
  MenuLabel,
  MenuSeparator,
  MenuTrigger,
} from '@/components/ui/menu'
import { useUi } from '@/components/uiStore'
import { useEngine } from '@/engine/useEngine'
import { useMotionMode, useSettings } from '@/lib/motionPreference'
import { ordinal, percent, queuePosition, remainingTime } from '@/engine/selectors'
import { formatBytes, formatEta, formatPct, formatSpeed } from '@/lib/format'
import type { DownloadItem } from '@/engine/types'
import { cn } from '@/lib/utils'

/*
  DownloadRow — one download, one continuous row.

  Collapsed (80px), four information groups on a shared grid so that
  corresponding information aligns across every row and every state:

    A  file identity   outlined type mark · filename (with disclosure
                       chevron, extension preserved when truncating) ·
                       downloaded of total
    B  progress        the segmented indicator · numeric percentage
    C  transfer        speed over remaining time, or the state when the
                       download is not transferring
    D  actions         the contextual primary action · overflow

  Hairline vertical rules sit between the groups where they meet, as in
  the reference. They are dividers, not progress: progress is the
  segmented indicator inside group B and nothing else.

  Clicking the row expands it in place. Every control inside the row
  stops the click before it reaches the row, so Pause, Resume, Retry and
  the overflow can never expand or collapse a download. No row is ever
  faded as a whole — an inactive download is quieter through the
  luminance of its individual values.
*/

/*
  Column geometry lives in index.css as `.av-row-grid` so that the four
  areas, their gaps and their separator pseudo-elements are declared in
  one place and the container queries can adjust them together.
*/

export interface RowDragProps {
  draggingId: string | null
  overId: string | null
  onDragStart: (id: string) => void
  onDragOverRow: (id: string) => void
  onDropRow: (id: string) => void
  onDragEnd: () => void
}

export const DownloadRow = memo(function DownloadRow({
  item,
  expanded,
  drag,
  queuePos,
  graphSeconds,
}: {
  graphSeconds?: number
  item: DownloadItem
  expanded: boolean
  drag: RowDragProps
  /** 1-based position in the queue, or null when the item is not queued. */
  queuePos: number | null
}) {
  const ui = useUi()
  // The app's own motion preference, not the library's OS-only one, so an
  // in-app choice actually governs the row's transitions.
  const { reduced: reduce } = useMotionMode()
  const handleClick = () => ui.dispatch({ type: 'toggleExpanded', id: item.id })

  return (
    <motion.div
      layout={reduce ? false : 'position'}
      transition={{ layout: { duration: 0.32, ease: [0.22, 1, 0.36, 1] } }}
      className="group/row relative border-b border-ln-900 bg-ink-950"
      onDragOver={(e) => {
        if (drag.draggingId && drag.draggingId !== item.id) {
          e.preventDefault()
          drag.onDragOverRow(item.id)
        }
      }}
      onDrop={(e) => {
        if (drag.draggingId) {
          e.preventDefault()
          drag.onDropRow(item.id)
        }
      }}
      data-row-id={item.id}
    >
      {/* surfaces: hover (120ms) and expanded (200ms), stacked so the
          expanded surface holds while the pointer is over the row */}
      <span
        aria-hidden
        className={cn(
          'pointer-events-none absolute inset-0 transition-colors duration-hover ease-out',
          !expanded && 'group-hover/row:bg-ink-800',
        )}
      />
      <span
        aria-hidden
        className={cn(
          'pointer-events-none absolute inset-0 bg-ink-850 transition-opacity duration-expand ease-out',
          expanded ? 'opacity-100' : 'opacity-0',
        )}
      />

      {drag.overId === item.id && drag.draggingId && drag.draggingId !== item.id && (
        <span aria-hidden className="absolute inset-x-7 top-0 z-10 h-px bg-fg" />
      )}

      {/* ---------------- the row — one continuous line ----------------
          Five explicit tracks in one shared template, so the segmented
          bar's left edge, the percentage's right edge, the status column
          and the action centres all land at the same x on every row, in
          every state. No track is `auto` or `max-content`: a track sized
          to its content would move as soon as a row's status text changed
          width, which is precisely how per-row misalignment appears.

          The bar and the percentage occupy two separate tracks of that
          same template, so the bar ends on a fixed line rather than where
          a particular percentage string happens to finish.

          The drag gutter is absolutely positioned in the row's padding and
          the separators are pseudo-elements, so neither is a grid item. */}
      <div
        role="button"
        tabIndex={0}
        aria-expanded={expanded}
        aria-controls={expanded ? `row-extra-${item.id}` : undefined}
        onClick={handleClick}
        onKeyDown={(e) => {
          if (e.target === e.currentTarget && e.key === 'Enter') handleClick()
        }}
        onFocus={() => ui.dispatch({ type: 'focus', id: item.id })}
        className="av-row-grid relative h-[80px] cursor-default select-none outline-none"
      >
        <DragGutter item={item} drag={drag} />

        {/* ---- A · file identity ---- */}
        <div className="av-cell-identity flex min-w-0 items-center gap-3 pr-4">
          <FileTypeIcon name={item.name} className={glyphTone(item)} />
          <div className="flex min-w-0 flex-col gap-1">
            <div className="flex min-w-0 items-center gap-1.5">
              <ChevronDown
                aria-hidden
                strokeWidth={2.1}
                className={cn(
                  'size-3.5 shrink-0 text-fg-faint transition-[transform,color] duration-chevron ease-out group-hover/row:text-fg-mute',
                  expanded && 'rotate-180',
                )}
              />
              <Filename name={item.name} status={item.status} />
              {item.priority === 'high' && item.status !== 'completed' && (
                <span className="shrink-0 font-mono text-[10px] text-fg-mute" title="High priority">
                  ↑
                </span>
              )}
              {item.speedLimit !== null && item.status === 'downloading' && (
                <span
                  className="shrink-0 font-mono text-[10px] uppercase tracking-[0.08em] text-fg-faint"
                  title={`Speed limit in effect — ${formatSpeed(item.speedLimit)}`}
                >
                  lim
                </span>
              )}
            </div>
            {/* the secondary line: size, or short plain-language feedback */}
            <div className="av-col-size numeric truncate text-[13px] leading-none">
              <SecondaryLine item={item} />
            </div>
          </div>
        </div>

        {/* ---- B · the segmented bar, on its own fixed track ---- */}
        <div className="av-cell-bar">
          <SegmentedProgress item={item} />
        </div>

        {/* ---- C · percentage, right-aligned on a fixed track ---- */}
        <div className="av-cell-pct">
          <span
            className={cn(
              'av-progress-pct numeric text-[14px] font-medium leading-none',
              item.status === 'downloading' && 'text-fg',
              item.status === 'paused' && 'text-fg-soft',
              item.status === 'failed' && 'text-fg-soft',
              item.status === 'completed' && 'text-fg-mute',
              item.status === 'queued' && 'text-fg-soft',
            )}
            title={PercentLabel(item, queuePos).title}
          >
            {PercentLabel(item, queuePos).text}
          </span>
        </div>

        {/* ---- D · status ---- */}
        <div className="av-cell-status flex min-w-0 flex-col items-start gap-1 text-left">
          <StatusPrimary item={item} />
          <StatusSecondary item={item} />
        </div>

        {/* ---- E · actions: two stable slots, occupied in every state ---- */}
        <div className="av-cell-actions">
          <span className="av-slot-primary">
            <PrimaryAction item={item} />
          </span>
          <span className="av-slot-overflow">
            <RowMenu item={item} />
          </span>
        </div>
      </div>

      {/* ---------------- the revealed additional information --------
          Height animates so the row opens in place; visibility is held
          until the collapse finishes so the controls inside are never
          tabbable while they are off-screen. */}
      <AnimatePresence initial={false}>
        {expanded && (
          <motion.div
            id={`row-extra-${item.id}`}
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: reduce ? 0 : 0.22, ease: [0.22, 1, 0.36, 1] }}
            className="relative overflow-hidden"
          >
            <DownloadDetails item={item} graphSeconds={graphSeconds} />
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  )
})

/* ------------------------------------------------------------------ */

function glyphTone(item: DownloadItem): string {
  switch (item.status) {
    case 'downloading':
      return 'text-fg-soft'
    case 'completed':
      return 'text-fg-mute'
    case 'queued':
    case 'paused':
      return 'text-fg-faint'
    case 'failed':
      return 'text-fg-mute'
  }
}

/*
  The filename truncates in the middle when space runs out, so the
  extension always survives:

    A_very_long_documentary_title_2160p_HDR….mp4

  The full name is available in the tooltip whenever it is clipped.
*/
function Filename({ name, status }: { name: string; status: DownloadItem['status'] }) {
  const dot = name.lastIndexOf('.')
  const base = dot > 0 ? name.slice(0, dot) : name
  const ext = dot > 0 ? name.slice(dot) : ''

  return (
    <h3
      className={cn(
        'flex min-w-0 items-baseline text-[15px] font-medium tracking-[-0.006em]',
        status === 'downloading' && 'text-fg',
        status === 'failed' && 'text-fg',
        (status === 'queued' || status === 'paused' || status === 'completed') && 'text-fg-soft',
      )}
      title={name}
    >
      <span className="min-w-0 truncate">{base}</span>
      <span className="shrink-0">{ext}</span>
    </h3>
  )
}

/*
  The secondary line under the filename: the size, or — when something is
  wrong — a short plain-language account of it. Only a confirmed byte
  count is ever claimed as saved, so the figure comes from the engine's
  own record of bytes written, never from an assumption.
*/
function SecondaryLine({ item }: { item: DownloadItem }) {
  if (item.status === 'failed') {
    const saved =
      item.downloaded > 0
        ? ` · ${formatBytes(item.downloaded)} saved`
        : ''
    return (
      <span className="text-fg-mute">
        {causeOf(item)}
        {saved}
      </span>
    )
  }
  switch (item.status) {
    case 'downloading':
    case 'paused':
      if (item.size === null) {
        return (
          <>
            <span className="text-fg-soft">{formatBytes(item.downloaded)}</span>
            <span className="text-fg-faint"> downloaded</span>
          </>
        )
      }
      return (
        <>
          <span className="text-fg-soft">{formatBytes(item.downloaded)}</span>
          <span className="text-fg-faint"> of {formatBytes(item.size)}</span>
        </>
      )
    case 'queued':
    case 'completed':
      return <span className="text-fg-mute">{formatBytes(item.size)}</span>
  }
}

/** The plain-language cause shown on the row's secondary line. */
function causeOf(item: DownloadItem): string {
  if (item.transient) return 'Connection lost'
  const e = (item.error ?? '').toLowerCase()
  if (e.includes('interrupt')) return 'Connection lost'
  if (e.includes('timeout') || e.includes('timed out')) return 'Timed out'
  if (e.includes('not found') || e.includes('404')) return 'File not found'
  if (e.includes('denied') || e.includes('403')) return 'Access denied'
  if (e.includes('disk') || e.includes('space')) return 'Not enough disk space'
  if (e.includes('checksum')) return 'Corrupted transfer'
  return item.error ?? 'Download failed'
}

/*
  The completion percentage. A known total reads as a percentage (0% for a
  transfer that has not started), an unknown total reads as an em dash,
  and a queued item shows its place in the queue — the status column
  carries its own "Queued" label, so the number is free to mean position.
*/
function PercentLabel(
  item: DownloadItem,
  queuePos: number | null,
): { text: ReactNode; title?: string } {
  if (item.status === 'queued') {
    return {
      text: queuePos !== null ? ordinal(queuePos) : '—',
      title: queuePos !== null ? `Position ${queuePos} in the queue` : 'Queued',
    }
  }
  if (item.status === 'completed') {
    return { text: '100%', title: 'Complete' }
  }
  const p = percent(item)
  if (p === null) {
    return { text: '—', title: 'Total size unknown — downloaded so far is shown under the filename' }
  }
  return { text: formatPct(Math.min(p, 99.9)) }
}

/* ------------------------------------------------------------------ */

/** The state word in the status column. */
function StatusPrimary({ item }: { item: DownloadItem }) {
  // A failed row can be in one of two conditions. While it is sitting
  // still the word is "Failed" and Retry is offered; once a retry is
  // actually under way the word becomes "Retrying…" and the button is
  // held disabled, so a second press cannot stack another attempt. The
  // error itself is preserved throughout — only the label changes.
  const text =
    item.transient
      ? 'Retrying…'
      : item.status === 'failed'
        ? 'Failed'
        : item.status === 'downloading'
          ? 'Downloading'
          : item.status === 'paused'
            ? 'Paused'
            : item.status === 'queued'
              ? 'Queued'
              : 'Completed'

  // The one place the restrained red appears on a row: an outlined alert
  // mark beside the word, in a slot that always exists so the label
  // changing can never move the column.
  return (
    <span className="flex min-w-0 items-center gap-1.5">
      {item.status === 'failed' && (
        <AlertTriangle
          className="size-3.5 shrink-0 text-fg-error"
          strokeWidth={1.75}
          aria-hidden
        />
      )}
      {item.status === 'completed' && (
        <Check className="av-check size-3.5 shrink-0 text-fg-soft" strokeWidth={2} aria-hidden />
      )}
      {/* Keyed by its own text so React replaces the node when the state
          word changes, which is what replays the fade. Without the key the
          element persists across a text change and the animation never
          restarts — the label would swap instantly instead of fading, and
          old and new would be briefly indistinguishable. */}
      <span
        key={text}
        className={cn(
          'av-fade-label truncate text-[14px] leading-none',
          item.status === 'downloading' && 'text-fg',
          item.status === 'paused' && 'text-fg-soft',
          item.status === 'queued' && 'text-fg-soft',
          item.status === 'completed' && 'text-fg-soft',
          item.status === 'failed' && 'text-fg-error',
        )}
      >
        {text}
      </span>
    </span>
  )
}

/** The status column's second line: speed over remaining time, or context. */
function StatusSecondary({ item }: { item: DownloadItem }) {
  const text = (() => {
    switch (item.status) {
      case 'downloading': {
        if (item.transient) return 'connection lost'
        if (item.speed <= 0) return null
        const eta = remainingTime(item)
        const parts: string[] = [formatSpeed(item.speed)]
        if (eta !== null) parts.push(formatEta(eta))
        else if (item.size === null) parts.push('size unknown')
        return parts.join(' · ')
      }
      case 'paused':
        return item.speedLimit ? `limit ${formatSpeed(item.speedLimit)}` : 'not transferring'
      case 'queued':
        return item.scheduledAt ? `starts ${formatClock(item.scheduledAt)}` : 'up next'
      case 'failed':
        if (item.transient) return 'reconnecting'
        return item.retries > 0
          ? `${item.retries} ${item.retries === 1 ? 'retry' : 'retries'} spent`
          : 'ready to retry'
      case 'completed':
        return item.completedAt ? formatClock(item.completedAt) : 'done'
    }
  })()
  if (!text) return null
  return (
    <span className="av-col-eta numeric w-full truncate text-[13px] leading-none text-fg-mute">
      {text}
    </span>
  )
}

function formatClock(ts: number): string {
  const d = new Date(ts)
  return `${d.getHours().toString().padStart(2, '0')}:${d.getMinutes().toString().padStart(2, '0')}`
}

/* ------------------------------------------------------------------ */

function PrimaryAction({ item }: { item: DownloadItem }) {
  const engine = useEngine()
  const ui = useUi()

  const { settings } = useSettings()
  const start = () => {
    const firstStart = item.downloaded === 0
    engine.dispatch({ type: 'startNow', id: item.id })
    if (firstStart && settings.showTransferWindow) {
      ui.dispatch({ type: 'openDialog', dialog: { kind: 'transfer', id: item.id } })
    }
  }

  const config = (() => {
    switch (item.status) {
      case 'downloading':
        return {
          label: 'Pause',
          short: 'Pause',
          icon: <Pause strokeWidth={1.75} />,
          run: () => engine.dispatch({ type: 'pause', id: item.id }),
          tone: 'text-fg-mute hover:text-fg',
          disabled: false,
        }
      case 'paused':
        return {
          label: 'Resume',
          short: 'Resume',
          icon: <Play strokeWidth={1.75} />,
          run: start,
          tone: 'text-fg-mute hover:text-fg',
          disabled: false,
        }
      case 'queued':
        return {
          label: 'Start',
          short: 'Start',
          icon: <Play strokeWidth={1.75} />,
          run: start,
          tone: 'text-fg-mute hover:text-fg',
          disabled: false,
        }
      case 'failed':
        // Retry occupies the same slot Pause would. A retry in flight is
        // disabled so a second press cannot stack another attempt.
        return {
          label: item.transient ? 'Retrying…' : 'Retry download',
          short: 'Retry',
          icon: <RotateCw strokeWidth={1.75} className={item.transient ? 'animate-spin' : undefined} />,
          run: () => engine.dispatch({ type: 'retry', id: item.id }),
          tone: 'text-fg-error hover:text-[#f0a29c]',
          disabled: item.transient,
        }
      case 'completed':
        return {
          label: 'Show in folder',
          short: 'Folder',
          icon: <FolderOpen strokeWidth={1.75} />,
          run: () => ui.toast({ title: 'Revealing in folder', detail: item.destination }),
          tone: 'text-fg-mute hover:text-fg',
          disabled: false,
        }
    }
  })()

  return (
    <Button
      variant="ghost"
      size="sm"
      aria-label={config.label}
      title={config.label}
      disabled={config.disabled}
      onClick={(e) => {
        // Two guards: the click must not reach the row (which would expand
        // it), and a disabled retry must not fire a second attempt.
        e.stopPropagation()
        e.preventDefault()
        if (config.disabled) return
        config.run()
      }}
      className={cn(
        'av-act-btn gap-1.5 px-2 text-[13px]',
        config.tone,
        config.disabled && 'pointer-events-none opacity-60',
      )}
    >
      <span key={item.status} className="av-fade-label flex items-center gap-1.5">
        {config.icon}
        <span className="av-col-act-label">{config.short}</span>
      </span>
    </Button>
  )
}

/*
  The reorder grip lives in the row's leading padding, absolutely
  positioned, so it occupies no grid track: a queued row and a completed
  row have byte-identical columns.
*/
function DragGutter({
  item,
  drag,
}: {
  item: DownloadItem
  drag: RowDragProps
}) {
  if (item.status !== 'queued' || item.scheduledAt) return null
  return (
    <span className="av-drag-gutter">
      <span
        draggable
        onDragStart={(e) => {
          e.stopPropagation()
          e.dataTransfer.setData('text/plain', item.id)
          e.dataTransfer.effectAllowed = 'move'
          drag.onDragStart(item.id)
        }}
        onDragEnd={drag.onDragEnd}
        onClick={(e) => e.stopPropagation()}
        aria-label={`Reorder ${item.name}`}
        className="flex h-full w-[14px] cursor-grab items-center text-fg-faint opacity-0 transition-opacity duration-hover ease-out group-hover/row:opacity-100 group-focus-within/row:opacity-100 active:cursor-grabbing"
      >
        <GripVertical className="size-3.5" strokeWidth={1.75} />
      </span>
    </span>
  )
}

/* ------------------------------------------------------------------ */

function RowMenu({ item }: { item: DownloadItem }) {
  const ui = useUi()
  const engine = useEngine()
  const isActive = item.status === 'downloading' || item.status === 'queued'

  return (
    <Menu>
      <MenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={`More actions for ${item.name}`}
          onClick={(e) => e.stopPropagation()}
          className="text-fg-mute hover:text-fg"
        >
          <MoreHorizontal strokeWidth={1.75} />
        </Button>
      </MenuTrigger>
      <MenuContent align="end" onClick={(e) => e.stopPropagation()}>
        <MenuItem onSelect={() => ui.dispatch({ type: 'openDialog', dialog: { kind: 'transfer', id: item.id } })}>
          <PanelsTopLeft className="size-3.5" /> Download window
        </MenuItem>
        <MenuSeparator />
        {item.status === 'downloading' && (
          <MenuItem onSelect={() => engine.dispatch({ type: 'pause', id: item.id })}>
            <Pause className="size-3.5" strokeWidth={1.6} /> Pause
          </MenuItem>
        )}
        {item.status === 'paused' && (
          <MenuItem onSelect={() => engine.dispatch({ type: 'resume', id: item.id })}>
            <Play className="size-3.5" strokeWidth={1.6} /> Resume
          </MenuItem>
        )}
        {item.status === 'failed' && (
          <MenuItem onSelect={() => engine.dispatch({ type: 'retry', id: item.id })}>
            <RotateCw className="size-3.5" strokeWidth={1.6} /> Retry
          </MenuItem>
        )}
        {item.status === 'completed' && (
          <>
            <MenuItem onSelect={() => ui.toast({ title: 'Opening', detail: item.name })}>
              Open file
            </MenuItem>
            <MenuItem
              onSelect={() => ui.toast({ title: 'Revealing in folder', detail: item.destination })}
            >
              <FolderOpen className="size-3.5" strokeWidth={1.6} /> Show in folder
            </MenuItem>
          </>
        )}
        {isActive && (
          <MenuItem
            onSelect={() =>
              ui.dispatch({ type: 'openDialog', dialog: { kind: 'confirm', id: item.id, intent: 'remove' } })
            }
          >
            Cancel download
          </MenuItem>
        )}
        <MenuItem onSelect={() => ui.dispatch({ type: 'openDialog', dialog: { kind: 'rename', id: item.id } })}>
          Rename…
        </MenuItem>
        <MenuItem
          onSelect={() =>
            ui.dispatch({ type: 'openDialog', dialog: { kind: 'destination', id: item.id } })
          }
        >
          Change destination…
        </MenuItem>

        <MenuSeparator />
        <MenuItem
          onSelect={() =>
            navigator.clipboard?.writeText(item.url).then(
              () => ui.toast({ title: 'Link copied', detail: item.url }),
              () => ui.toast({ title: 'Could not copy link' }),
            )
          }
        >
          Copy source URL
        </MenuItem>

        {(isActive || item.status === 'paused') && (
          <>
            <MenuSeparator />
            <MenuItem
              variant="danger"
              onSelect={() =>
                ui.dispatch({ type: 'openDialog', dialog: { kind: 'confirm', id: item.id, intent: 'remove' } })
              }
            >
              Remove from list
            </MenuItem>
          </>
        )}
        {item.status === 'completed' && (
          <>
            <MenuSeparator />
            <MenuItem onSelect={() => engine.dispatch({ type: 'removeFromHistory', id: item.id })}>
              Remove from history
            </MenuItem>
            <MenuItem
              variant="danger"
              onSelect={() =>
                ui.dispatch({ type: 'openDialog', dialog: { kind: 'confirm', id: item.id, intent: 'deleteFile' } })
              }
            >
              Delete file…
            </MenuItem>
          </>
        )}
        {item.status === 'failed' && (
          <>
            <MenuSeparator />
            <MenuItem onSelect={() => engine.dispatch({ type: 'removeFromHistory', id: item.id })}>
              Remove from list
            </MenuItem>
            <MenuItem
              variant="danger"
              onSelect={() =>
                ui.dispatch({ type: 'openDialog', dialog: { kind: 'confirm', id: item.id, intent: 'deleteFile' } })
              }
            >
              Delete partial file…
            </MenuItem>
          </>
        )}
      </MenuContent>
    </Menu>
  )
}

export type { ReactNode }
