import * as React from 'react'
import { ChevronDown, FolderClosed, FolderOpen } from 'lucide-react'
import {
  Menu,
  MenuContent,
  MenuItem,
  MenuLabel,
  MenuTrigger,
} from '@/components/ui/menu'
import { cn } from '@/lib/utils'

/*
  DestinationSelector — where the file will be written.

  A folder mark, the selected directory, a dropdown chevron, and a
  separate Browse control that hands off to the operating system's own
  directory picker. The dropdown offers the default download directory,
  recently used destinations, and any directory the user has pinned.

  Two lines, no boxed field: the path brightens on hover and the whole
  row is the control, matching the reference's flat, borderless feel.
*/

export interface DestinationSelectorProps {
  value: string
  defaultDestination: string
  recent: string[]
  pinned?: string[]
  onChange: (destination: string) => void
  /** Opens the native directory picker. */
  onBrowse: () => void
}

export function DestinationSelector({
  value,
  defaultDestination,
  recent,
  pinned = [],
  onChange,
  onBrowse,
}: DestinationSelectorProps) {
  // Recent destinations carry their own label so the user is not asked to
  // parse a long path to recognise where they saved something.
  const options = React.useMemo(() => {
    const seen = new Set<string>()
    const list: { path: string; label: string; hint?: string }[] = []
    const push = (path: string, label: string, hint?: string) => {
      if (!path || seen.has(path)) return
      seen.add(path)
      list.push({ path, label, hint })
    }
    push(defaultDestination, 'Downloads', 'default')
    for (const p of pinned) push(p, labelFor(p))
    for (const p of recent) push(p, labelFor(p), 'recent')
    return list
  }, [defaultDestination, pinned, recent])

  return (
    <div className="mt-2 flex items-center gap-2.5">
      <Menu>
        <MenuTrigger asChild>
          <button
            type="button"
            className="group flex min-w-0 flex-1 items-center gap-3 rounded-[6px] border border-ln-700 px-3 py-2.5 text-left transition-colors duration-hover ease-out hover:border-ln-500 hover:bg-ink-750"
            aria-label={`Destination: ${value}`}
          >
            <FolderClosed className="size-4 shrink-0 text-fg-mute" strokeWidth={1.75} />
            <span className="min-w-0 flex-1 truncate text-[14px] text-fg" title={value}>
              {value}
            </span>
            <ChevronDown
              className="size-4 shrink-0 text-fg-mute transition-colors duration-hover group-hover:text-fg-soft"
              strokeWidth={1.75}
            />
          </button>
        </MenuTrigger>
        <MenuContent align="start" className="min-w-[320px]">
          <MenuLabel>Save to</MenuLabel>
          {options.map((o) => (
            <MenuItem key={o.path} onSelect={() => onChange(o.path)}>
              <span className="w-3.5 text-center font-mono text-[10px]">
                {o.path === value ? '●' : ''}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[12px] text-fg-soft">{o.label}</span>
                <span className="block truncate font-mono text-[10px] text-fg-faint">
                  {o.path}
                </span>
              </span>
              {o.hint && (
                <span className="ml-auto shrink-0 pl-3 font-mono text-[10px] uppercase tracking-[0.08em] text-fg-faint">
                  {o.hint}
                </span>
              )}
            </MenuItem>
          ))}
        </MenuContent>
      </Menu>

      <button
        type="button"
        onClick={onBrowse}
        className={cn(
          'flex shrink-0 items-center gap-2 rounded-[6px] border border-ln-700 px-3 py-2.5',
          'text-[13px] text-fg-soft transition-colors duration-hover ease-out',
          'hover:border-ln-500 hover:bg-ink-750 hover:text-fg',
        )}
      >
        <FolderOpen className="size-4" strokeWidth={1.75} />
        Browse
      </button>
    </div>
  )
}

/** The last two path segments — enough to recognise a folder at a glance. */
function labelFor(path: string): string {
  const parts = path.split(/[\\/]/).filter(Boolean)
  return parts.slice(-2).join(' / ') || path
}
