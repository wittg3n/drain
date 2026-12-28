import { useEffect } from 'react'
import { X } from 'lucide-react'
import { useUi, type Toast } from '@/components/uiStore'

/*
  Toasts — bottom-left, graphite, hairline. They confirm an action with
  one sentence and a detail line; they never celebrate.
*/
export function Toasts() {
  const ui = useUi()
  if (ui.toasts.length === 0) return null
  return (
    <div className="pointer-events-none absolute bottom-4 left-7 z-[60] flex w-[300px] max-w-[calc(100%-56px)] flex-col gap-2">
      {ui.toasts.map((t) => (
        <ToastCard key={t.id} toast={t} />
      ))}
    </div>
  )
}

function ToastCard({ toast }: { toast: Toast }) {
  const ui = useUi()
  useEffect(() => {
    const timer = setTimeout(() => ui.dispatch({ type: 'dismissToast', id: toast.id }), 4600)
    return () => clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [toast.id])

  return (
    <div className="av-toast pointer-events-auto rounded-[6px] border border-ln-700 bg-ink-850 px-3 py-2.5 shadow-[0_12px_32px_-12px_rgba(0,0,0,0.8)]">
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <div className="text-[12px] font-medium text-fg">{toast.title}</div>
          {toast.detail && (
            <div className="mt-0.5 truncate text-[11px] text-fg-mute">{toast.detail}</div>
          )}
        </div>
        <button
          type="button"
          aria-label="Dismiss"
          onClick={() => ui.dispatch({ type: 'dismissToast', id: toast.id })}
          className="-mr-1 -mt-0.5 rounded-[4px] p-1 text-fg-faint transition-colors duration-hover hover:text-fg-soft"
        >
          <X className="size-3" strokeWidth={1.6} />
        </button>
      </div>
    </div>
  )
}
