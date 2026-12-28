import { Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useUi } from '@/components/uiStore'

/*
  Empty state — an instrument at rest, not a hero section. A single
  quiet line, the action that matters, and the shortcut for it.
*/
export function EmptyState({ filtered }: { filtered: boolean }) {
  const ui = useUi()
  return (
    <div className="flex flex-col items-start px-7 py-16">
      <p className="text-[14px] text-fg-mute">
        {filtered ? 'Nothing matches this filter.' : 'Nothing in the queue.'}
      </p>
      <div className="mt-5 flex items-center gap-3">
        {filtered ? (
          <Button variant="outline" size="default" onClick={() => ui.dispatch({ type: 'resetFilters' })}>
            Clear filters
          </Button>
        ) : (
          <>
            <Button
              variant="primary"
              className="gap-1.5"
              onClick={() => ui.dispatch({ type: 'openDialog', dialog: { kind: 'add' } })}
            >
              <Plus className="size-3.5" strokeWidth={2} />
              Add link
            </Button>
            <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-fg-faint">
              or paste a link
            </span>
          </>
        )}
      </div>
    </div>
  )
}
