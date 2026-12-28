import { useEffect, useMemo, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import { AppHeader } from '@/components/AppHeader'
import { DownloadFilters } from '@/components/DownloadFilters'
import { DownloadRow, type RowDragProps } from '@/components/DownloadRow'
import { EmptyState } from '@/components/EmptyState'
import { Toasts } from '@/components/Toasts'
import { WindowChrome, TitleBar } from '@/components/WindowChrome'
import { DownloadInfoDialog } from '@/components/dialogs/DownloadInfoDialog'
import { SettingsView } from '@/components/SettingsView'
import {
  ConfirmDialog,
  DestinationDialog,
  RenameDialog,
  ShortcutsDialog,
} from '@/components/dialogs/SmallDialogs'
import { TooltipProvider } from '@/components/ui/tooltip'
import { UiProvider, useUi } from '@/components/uiStore'
import { EngineProvider, useEngine, useEngineSnapshot } from '@/engine/useEngine'
import { SettingsProvider } from '@/lib/motionPreference'
import { applyQuery, queuePosition, sectioned } from '@/engine/selectors'
import { extractUrls } from '@/engine/engine'
import type { DownloadItem, FilterKey } from '@/engine/types'

/*
  DownloadList — the application. One continuous queue under a
  lightweight header and a live status sentence. No sidebar, no tab bar,
  no card grid. Every piece here composes the engine and the UI state
  through the two providers.
*/
export default function App() {
  return (
    <SettingsProvider>
      <EngineProvider>
        <UiProvider>
        <TooltipProvider delayDuration={650} skipDelayDuration={300}>
          <WindowChrome>
            <TitleBar />
            <DownloadList />
          </WindowChrome>
          </TooltipProvider>
        </UiProvider>
      </EngineProvider>
    </SettingsProvider>
  )
}

function DownloadList() {
  const engine = useEngine()
  const snapshot = useEngineSnapshot()
  const ui = useUi()
  const listRef = useRef<HTMLDivElement>(null)

  const items = snapshot.items

  // `snapshot` is the fresh envelope published on every engine change;
  // `items` keeps its identity across ticks (the engine mutates items in
  // place), so the snapshot — not the array — is the honest dependency.
  const visible = useMemo(
    () =>
      applyQuery(items, {
        filter: ui.filter,
        search: ui.search,
        sortKey: ui.sortKey,
        sortAsc: ui.sortAsc,
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [snapshot, ui.filter, ui.search, ui.sortKey, ui.sortAsc],
  )

  const sections = useMemo(() => sectioned(visible), [visible])
  const filtered = ui.filter !== 'all' || ui.search.trim() !== ''

  const hasSelection = filtered
  const canPauseAll = items.some((i) => i.status === 'downloading' || i.status === 'queued')
  const canResumeAll = items.some((i) => i.status === 'paused')

  /* The settled default order, used until the user picks a sort:
     active · failed · queued · paused · completed. It is derived, so it
     is stable as bytes land — a row only moves when its state changes,
     never while the user is reading it. */

  /* ---- global keyboard ------------------------------------------------ */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null
      const typing =
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)

      /*
        Ctrl+V opens Add link — it does NOT read the clipboard.

        The previous version called navigator.clipboard.readText() from this
        handler, which is a programmatic read made with no user gesture on
        the element in question. In a browser that triggers the permission
        prompt the brief describes, and with permission denied it left Add
        link unable to open at all.

        Opening the dialog and letting the user paste into its textarea is
        both simpler and correct: the paste is an ordinary edit the browser
        already permits, it produces exactly one insertion, and no clipboard
        text is ever read, stored or logged by the app.
      */
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'v' && !typing && ui.dialog === null) {
        e.preventDefault()
        ui.dispatch({ type: 'openDialog', dialog: { kind: 'add' } })
        return
      }
      if ((e.ctrlKey || e.metaKey) && e.key === ',') {
        e.preventDefault()
        ui.dispatch({ type: 'openDialog', dialog: { kind: 'settings' } })
        return
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
        e.preventDefault()
        ui.dispatch({ type: 'setSearchOpen', open: true })
        return
      }
      if (typing) return

      if (e.key === '?') {
        ui.dispatch({ type: 'openDialog', dialog: { kind: 'shortcuts' } })
        return
      }
      if (e.key === 'Escape') {
        if (ui.dialog === null) ui.dispatch({ type: 'collapse' })
        return
      }
      if (e.key === ' ') {
        // Space acts on a row only when focus is inside the list — never
        // when a header or dialog control is focused.
        const inRow = (target?.closest?.('[data-row-id]') ?? null) !== null
        if (!inRow) return
        const id = ui.focusedId ?? ui.expandedId
        if (!id) return
        e.preventDefault()
        const item = items.find((i) => i.id === id)
        if (!item) return
        if (item.status === 'downloading' || item.status === 'queued') {
          engine.dispatch({ type: 'pause', id })
        } else if (item.status === 'paused') {
          engine.dispatch({ type: 'resume', id })
        }
        return
      }
      /*
        The list's own shortcuts stop at the Settings view. Filters, sorting
        and pause-all act on the list, which is not what the user is looking
        at while that view is open; leaving them live would let a keystroke
        change the list invisibly behind the panel. Escape is deliberately
        not blocked — it is how a full view is closed.
      */
      if (ui.dialog?.kind === 'settings') return

      const filterKeys: Record<string, FilterKey> = {
        '1': 'all',
        '2': 'downloading',
        '3': 'queued',
        '4': 'paused',
        '5': 'failed',
        '6': 'completed',
      }
      if (e.key in filterKeys) {
        ui.dispatch({ type: 'setFilter', filter: filterKeys[e.key] })
        return
      }
      if (e.key.toLowerCase() === 'a') {
        if (canPauseAll) engine.dispatch({ type: 'pauseAll' })
        else if (canResumeAll) engine.dispatch({ type: 'resumeAll' })
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [engine, ui, items, canPauseAll, canResumeAll])

  /* ---- drag reordering ------------------------------------------------- */
  const drag: RowDragProps = {
    draggingId: ui.dragId,
    overId: ui.dragOverId,
    onDragStart: (id) => ui.dispatch({ type: 'drag', id, overId: null }),
    onDragOverRow: (overId) => ui.dispatch({ type: 'drag', id: ui.dragId, overId }),
    onDropRow: (targetId) => {
      if (ui.dragId && ui.dragId !== targetId) {
        const target = items.find((i) => i.id === targetId)
        if (target && target.status === 'queued') {
          engine.dispatch({ type: 'reorderQueue', id: ui.dragId, beforeId: targetId })
        }
      }
      ui.dispatch({ type: 'drag', id: null, overId: null })
    },
    onDragEnd: () => ui.dispatch({ type: 'drag', id: null, overId: null }),
  }

  // Queue position is list-level knowledge, so it is resolved here and
  // handed to the row as a plain prop — the row itself stays a pure
  // function of what it is given.
  const queuePositions = useMemo(() => {
    const map = new Map<string, number>()
    items
      .filter((i) => i.status === 'queued')
      .forEach((item) => map.set(item.id, queuePosition(items, item.id) ?? 0))
    return map
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [snapshot])

  const renderRow = (item: DownloadItem) => (
    <DownloadRow
      key={item.id}
      item={item}
      expanded={ui.expandedId === item.id}
      drag={drag}
      queuePos={queuePositions.get(item.id) ?? null}
    />
  )

  return (
    <div className="relative flex min-h-0 flex-1 flex-col bg-ink-950">
      <AppHeader items={items} canPauseAll={canPauseAll} canResumeAll={canResumeAll} />

      {/* the list — one continuous column. The filter navigation is sticky
          so it stays reachable while the queue scrolls beneath it.
          `scrollbar-gutter: stable` reserves the scrollbar's width whether
          or not it is showing, so rows do not shift sideways the moment the
          list becomes scrollable. */}
      <div
        ref={listRef}
        className="av-list min-h-0 flex-1 overflow-y-auto overscroll-contain pb-10"
      >
        <DownloadFilters items={items} />

        {sections.length === 0 ? (
          <EmptyState filtered={filtered} />
        ) : (
          sections.map((section) => (
            <div key={section.key}>
              {/* The completed boundary is the one division in the list;
                  it also carries the Clear action. No queue heading. */}
              {section.key === 'history' && (
                <div className="flex items-center gap-3 px-7 pb-1 pt-3.5">
                  <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-fg-faint">
                    Completed
                  </span>
                  <span className="h-px flex-1 bg-ln-900" />
                  <button
                    type="button"
                    className="text-[10px] uppercase tracking-[0.1em] text-fg-mute transition-colors duration-hover hover:text-fg"
                    onClick={() => {
                      engine.dispatch({ type: 'clearCompleted' })
                      ui.toast({
                        title: 'History cleared',
                        detail: 'Completed items were removed from the list. Files stayed on disk.',
                      })
                    }}
                  >
                    Clear
                  </button>
                </div>
              )}
              <motion.div layout transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}>
                {section.items.map(renderRow)}
              </motion.div>
            </div>
          ))
        )}

      </div>

      <Toasts />
      <DownloadInfoDialog />
      {ui.dialog?.kind === 'settings' && <SettingsView />}
      <RenameDialog />
      <DestinationDialog />
      <ConfirmDialog />
      <ShortcutsDialog />
    </div>
  )
}
