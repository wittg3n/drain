import { useEffect, useMemo, useRef, type ReactNode } from 'react'
import {
  Search,
  Plus,
  MoreHorizontal,
  ArrowDown,
  Pause,
  Play,
  Settings,
  Keyboard,
  CheckCheck,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Menu,
  MenuContent,
  MenuItem,
  MenuLabel,
  MenuSeparator,
  MenuTrigger,
} from '@/components/ui/menu'
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip'
import { useUi } from '@/components/uiStore'
import { useEngine, useEngineSnapshot } from '@/engine/useEngine'
import { totalSpeed } from '@/engine/selectors'
import { formatSpeed } from '@/lib/format'
import type { DownloadItem } from '@/engine/types'
import { cn } from '@/lib/utils'

/*
  DownloadHeader — the application header.

    Downloads  │  ↓ 11.2 MB/s                    ⌕  ⋯  + Add link

  The title carries the aggregate transfer rate: a thin vertical divider,
  a downward arrow, and the sum of every currently transferring item's
  speed. The figure is derived, never decorative.

  On the right, only the controls that earn a permanent place: search
  (which expands inline when activated), the overflow menu holding global
  actions and preferences, and Add link — the single strongest
  high-contrast action in the main window.
*/
export function AppHeader({
  items,
  canPauseAll,
  canResumeAll,
}: {
  items: DownloadItem[]
  canPauseAll: boolean
  canResumeAll: boolean
}) {
  const ui = useUi()
  const engine = useEngine()
  const snapshot = useEngineSnapshot()
  const searchRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (ui.searchOpen) searchRef.current?.focus()
  }, [ui.searchOpen])

  const completedCount = snapshot.items.filter((i) => i.status === 'completed').length

  // The engine mutates items in place, so the fresh snapshot envelope —
  // not the array identity — is what changes as transfers advance.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const speed = useMemo(() => totalSpeed(items), [snapshot])
  const transferring = items.some((i) => i.status === 'downloading')

  return (
    <header className="relative z-10 flex h-[68px] shrink-0 items-center gap-1.5 px-7">
      {/* LEFT — the title, the divider, the aggregate rate */}
      <div className="mr-auto flex items-center gap-5">
        <button
          type="button"
          onClick={() => ui.dispatch({ type: 'resetFilters' })}
          className="rounded-[4px] text-left text-[28px] font-semibold leading-none tracking-[-0.02em] text-fg transition-colors duration-hover ease-out hover:text-white"
          aria-label="Downloads — reset all filters"
        >
          Downloads
        </button>

        <div className="flex items-center gap-[18px]">
          <span aria-hidden className="h-[22px] w-px shrink-0 bg-ln-700" />
          <span
            className="flex items-center gap-2"
            title={transferring ? 'Aggregate download speed' : 'No active transfers'}
          >
            <ArrowDown
              className={cn('size-[15px]', transferring ? 'text-fg-soft' : 'text-fg-faint')}
              strokeWidth={1.75}
              aria-hidden
            />
            <span
              className={cn(
                'numeric text-[14px] font-medium leading-none',
                transferring ? 'text-fg-soft' : 'text-fg-faint',
              )}
            >
              {transferring && speed > 0 ? formatSpeed(speed) : 'idle'}
            </span>
          </span>
        </div>
      </div>

      {/* RIGHT — search (expands inline), overflow, Add link */}
      {ui.searchOpen ? (
        <div className="flex items-center gap-2 av-fade-in">
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-2 top-1/2 size-3.5 -translate-y-1/2 text-fg-faint"
              strokeWidth={1.75}
            />
            <Input
              ref={searchRef}
              variant="line"
              value={ui.search}
              onChange={(e) => ui.dispatch({ type: 'setSearch', search: e.target.value })}
              onKeyDown={(e) => {
                if (e.key === 'Escape') ui.dispatch({ type: 'setSearchOpen', open: false })
                if (e.key === 'Enter') e.currentTarget.blur()
              }}
              placeholder="Filter by name, URL or folder"
              className="h-8 w-[248px] pl-7 text-[13px]"
              aria-label="Search downloads"
            />
          </div>
        </div>
      ) : (
        <Tooltip delayDuration={600}>
          <TooltipTrigger asChild>
            <Button
              size="icon"
              aria-label="Search"
              onClick={() => ui.dispatch({ type: 'setSearchOpen', open: true })}
            >
              <Search strokeWidth={1.75} />
            </Button>
          </TooltipTrigger>
          <TooltipContent side="bottom" className="text-fg-mute">
            Search <KeyHint>Ctrl F</KeyHint>
          </TooltipContent>
        </Tooltip>
      )}

      <Menu>
        <MenuTrigger asChild>
          <Button size="icon" aria-label="More actions">
            <MoreHorizontal strokeWidth={1.75} />
          </Button>
        </MenuTrigger>
        <MenuContent align="end" className="min-w-[216px]">
          <MenuLabel>Queue controls</MenuLabel>
          <MenuItem disabled={!canPauseAll} onSelect={() => engine.dispatch({ type: 'pauseAll' })}>
            <Pause strokeWidth={1.6} className="size-3.5" />
            Pause all
          </MenuItem>
          <MenuItem disabled={!canResumeAll} onSelect={() => engine.dispatch({ type: 'resumeAll' })}>
            <Play strokeWidth={1.6} className="size-3.5" />
            Resume all
          </MenuItem>
          <MenuItem
            disabled={completedCount === 0}
            onSelect={() => {
              engine.dispatch({ type: 'clearCompleted' })
              ui.toast({
                title: 'History cleared',
                detail: `${completedCount} completed ${completedCount === 1 ? 'item' : 'items'} removed from the list. Files on disk were not touched.`,
              })
            }}
          >
            <CheckCheck strokeWidth={1.6} className="size-3.5" />
            Clear completed
          </MenuItem>
          <MenuSeparator />
          <MenuItem onSelect={() => ui.dispatch({ type: 'openDialog', dialog: { kind: 'settings' } })}>
            <Settings strokeWidth={1.6} className="size-3.5" />
            Settings
            <span className="ml-auto pl-6 font-mono text-[10px] tracking-[0.04em] text-fg-faint">
              Ctrl ,
            </span>
          </MenuItem>
          <MenuItem onSelect={() => ui.dispatch({ type: 'openDialog', dialog: { kind: 'shortcuts' } })}>
            <Keyboard strokeWidth={1.6} className="size-3.5" />
            Keyboard shortcuts
            <span className="ml-auto pl-6 font-mono text-[10px] tracking-[0.04em] text-fg-faint">?</span>
          </MenuItem>
        </MenuContent>
      </Menu>

      <Button
        variant="primary"
        className="ml-2 h-8 gap-1.5 rounded-[5px] pl-2.5 pr-3.5 text-[13px]"
        onClick={() => ui.dispatch({ type: 'openDialog', dialog: { kind: 'add' } })}
      >
        <Plus strokeWidth={2.1} className="size-[15px]" />
        Add link
      </Button>
    </header>
  )
}

export function KeyHint({ children }: { children: ReactNode }) {
  return <span className="ml-1.5 font-mono text-[10px] text-fg-faint">{children}</span>
}
