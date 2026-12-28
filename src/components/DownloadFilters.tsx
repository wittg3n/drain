import { useMemo } from 'react'
import { ArrowUpDown } from 'lucide-react'
import {
  Menu,
  MenuContent,
  MenuItem,
  MenuLabel,
  MenuRadioGroup,
  MenuRadioItem,
  MenuSeparator,
  MenuTrigger,
} from '@/components/ui/menu'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useUi } from '@/components/uiStore'
import { useEngineSnapshot } from '@/engine/useEngine'
import { SORT_LABELS, statusCounts, type SortKey } from '@/engine/selectors'
import type { DownloadItem, FilterKey } from '@/engine/types'
import { cn } from '@/lib/utils'

/*
  DownloadFilters — the horizontal typographic filtering system.

    All 6   Active 2   Queued 1   Paused 1   Failed 1   Completed 1     ⇅

  Each filter is a status name, its live count, and controlled spacing.
  The selected filter is bright, medium weight, and carries a short 2px
  white underline; inactive filters are muted with a subtle hover. No
  pills, no boxes, no segmented container.

  An empty optional category hides itself, but All and the currently
  selected filter always remain, so the navigation never loses its
  bearings or strands the user in an empty view. Sort sits at the far
  right. A subtle hairline separates this from the list.
*/

const OPTIONAL: { key: FilterKey; label: string }[] = [
  { key: 'downloading', label: 'Active' },
  { key: 'queued', label: 'Queued' },
  { key: 'paused', label: 'Paused' },
  { key: 'failed', label: 'Failed' },
  { key: 'completed', label: 'Completed' },
]

export function DownloadFilters({ items }: { items: DownloadItem[] }) {
  const ui = useUi()
  const snapshot = useEngineSnapshot()
  // The engine mutates items in place, so the snapshot is the dependency
  // that actually changes as downloads move between states.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const counts = useMemo(() => statusCounts(items), [snapshot])

  return (
    <nav
      aria-label="Filter downloads"
      className="sticky top-0 z-20 flex shrink-0 items-center gap-6 border-b border-ln-900 bg-ink-950 px-7 pb-3 pt-0.5"
    >
      <FilterButton
        label="All"
        count={counts.all}
        active={ui.filter === 'all'}
        onClick={() => ui.dispatch({ type: 'setFilter', filter: 'all' })}
      />

      {OPTIONAL.map((f) => {
        const count = counts[f.key]
        const selected = ui.filter === f.key
        // Hide an empty category unless it is the one currently selected.
        if (count === 0 && !selected) return null
        return (
          <FilterButton
            key={f.key}
            label={f.label}
            count={count}
            active={selected}
            onClick={() => ui.dispatch({ type: 'setFilter', filter: f.key })}
          />
        )
      })}

      <div className="ml-auto">
        <SortMenu />
      </div>
    </nav>
  )
}

function FilterButton({
  label,
  count,
  active,
  onClick,
}: {
  label: string
  count: number
  active: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        'group relative inline-flex items-baseline gap-[7px] rounded-[3px] text-[14px] leading-none transition-colors duration-hover ease-out',
        active ? 'font-medium text-fg' : 'text-fg-mute hover:text-fg-soft',
      )}
    >
      <span>{label}</span>
      <span
        className={cn(
          'numeric text-[12px] transition-colors duration-hover ease-out',
          active ? 'text-fg-soft' : 'text-fg-faint group-hover:text-fg-mute',
        )}
      >
        {count}
      </span>
      <span
        aria-hidden
        className={cn(
          'absolute inset-x-0 -bottom-2 h-[2px] origin-left bg-fg transition-transform duration-hover ease-out',
          active ? 'scale-x-100' : 'scale-x-0',
        )}
      />
    </button>
  )
}

function SortMenu() {
  const ui = useUi()
  const keys = Object.keys(SORT_LABELS) as SortKey[]
  return (
    <Menu>
      <Tooltip delayDuration={600}>
        <TooltipTrigger asChild>
          <MenuTrigger asChild>
            <Button
              variant="ghost"
              size="sm"
              className="gap-1.5 px-2 text-[13px] text-fg-mute hover:text-fg"
              aria-label="Sort downloads"
            >
              <ArrowUpDown strokeWidth={1.75} className="size-[15px]" />
              Sort
            </Button>
          </MenuTrigger>
        </TooltipTrigger>
        <TooltipContent side="bottom" className="text-fg-mute">
          {SORT_LABELS[ui.sortKey]}
        </TooltipContent>
      </Tooltip>
      <MenuContent align="end" className="min-w-[200px]">
        <MenuLabel>Sort by</MenuLabel>
        <MenuRadioGroup
          value={ui.sortKey}
          onValueChange={(v) => ui.dispatch({ type: 'setSort', key: v as SortKey })}
        >
          {keys.map((key) => (
            <MenuRadioItem key={key} value={key} onSelect={(e) => e.preventDefault()}>
              {SORT_LABELS[key]}
            </MenuRadioItem>
          ))}
        </MenuRadioGroup>
        <MenuSeparator />
        <MenuItem
          onSelect={() => ui.dispatch({ type: 'setSort', key: ui.sortKey, asc: !ui.sortAsc })}
        >
          <ArrowUpDown strokeWidth={1.6} className="size-3.5" />
          {ui.sortAsc ? 'Ascending' : 'Descending'}
          <span className="ml-auto font-mono text-[10px] text-fg-faint">
            {ui.sortAsc ? '↑' : '↓'}
          </span>
        </MenuItem>
      </MenuContent>
    </Menu>
  )
}
