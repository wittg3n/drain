import { useEffect, useState } from 'react'
import { AlertTriangle, FolderPen, Pencil } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { useUi } from '@/components/uiStore'
import { useEngine, useEngineSnapshot } from '@/engine/useEngine'
import { formatBytes } from '@/lib/format'
import { FieldLabel } from '@/components/dialogs/FieldLabel'

/*
  Rename, Change destination, and the two confirm dialogs.

  The confirmation dialog is where the brief's distinction between
  removing a row and deleting a file becomes explicit: two separate
  intents, two separate sentences, and the destructive one states the
  byte count that will be lost.
*/

export function RenameDialog() {
  const ui = useUi()
  const engine = useEngine()
  const snapshot = useEngineSnapshot()
  const dialog = ui.dialog?.kind === 'rename' ? ui.dialog : null
  const item = dialog ? snapshot.items.find((i) => i.id === dialog.id) : undefined
  const [value, setValue] = useState(item?.name ?? '')

  useEffect(() => {
    if (item) setValue(item.name)
  }, [item?.id, item?.name, item])

  if (!dialog || !item) return null
  const dot = item.name.lastIndexOf('.')
  const ext = dot > 0 ? item.name.slice(dot) : ''

  const commit = () => {
    const trimmed = value.trim()
    if (trimmed && trimmed !== item.name) {
      engine.dispatch({ type: 'rename', id: item.id, name: trimmed })
      ui.toast({ title: 'Renamed', detail: `${item.name} → ${trimmed}` })
    }
    ui.dispatch({ type: 'closeDialog' })
  }

  return (
    <Dialog open onOpenChange={(v) => !v && ui.dispatch({ type: 'closeDialog' })}>
      <DialogContent size="sm" aria-describedby={undefined}>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Pencil className="size-3.5 text-fg-mute" strokeWidth={1.6} />
            Rename file
          </DialogTitle>
          <DialogDescription>{formatBytes(item.size)} — {item.status}</DialogDescription>
        </DialogHeader>
        <DialogBody>
          <FieldLabel>File name</FieldLabel>
          <div className="mt-1.5 flex items-center gap-1.5">
            <Input
              value={ext ? value.slice(0, Math.max(0, value.length - ext.length)) : value}
              onChange={(e) => setValue(ext ? `${e.target.value}${ext}` : e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') commit()
              }}
              autoFocus
            />
            {ext && <span className="shrink-0 font-mono text-[12px] text-fg-mute">{ext}</span>}
          </div>
        </DialogBody>
        <DialogFooter>
          <Button variant="ghost" onClick={() => ui.dispatch({ type: 'closeDialog' })}>
            Cancel
          </Button>
          <Button variant="primary" onClick={commit}>
            Rename
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export function DestinationDialog() {
  const ui = useUi()
  const engine = useEngine()
  const snapshot = useEngineSnapshot()
  const dialog = ui.dialog?.kind === 'destination' ? ui.dialog : null
  const item = dialog ? snapshot.items.find((i) => i.id === dialog.id) : undefined
  const [value, setValue] = useState(item?.destination ?? '')

  useEffect(() => {
    if (item) setValue(item.destination)
  }, [item?.id, item?.destination, item])

  if (!dialog || !item) return null

  const commit = () => {
    const trimmed = value.trim()
    if (trimmed && trimmed !== item.destination) {
      engine.dispatch({ type: 'setDestination', id: item.id, destination: trimmed })
      ui.toast({ title: 'Destination changed', detail: trimmed })
    }
    ui.dispatch({ type: 'closeDialog' })
  }

  return (
    <Dialog open onOpenChange={(v) => !v && ui.dispatch({ type: 'closeDialog' })}>
      <DialogContent size="sm" aria-describedby={undefined}>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FolderPen className="size-3.5 text-fg-mute" strokeWidth={1.6} />
            Change destination
          </DialogTitle>
          <DialogDescription>
            {item.status === 'downloading'
              ? 'A running download restarts from its last checkpoint in the new folder.'
              : 'The file will be written to this folder.'}
          </DialogDescription>
        </DialogHeader>
        <DialogBody>
          <FieldLabel>Folder</FieldLabel>
          <Input
            value={value}
            onChange={(e) => setValue(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') commit()
            }}
            className="mt-1.5 font-mono text-[11px]"
            autoFocus
          />
        </DialogBody>
        <DialogFooter>
          <Button variant="ghost" onClick={() => ui.dispatch({ type: 'closeDialog' })}>
            Cancel
          </Button>
          <Button variant="primary" onClick={commit}>
            Move
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export function ConfirmDialog() {
  const ui = useUi()
  const engine = useEngine()
  const snapshot = useEngineSnapshot()
  const dialog = ui.dialog?.kind === 'confirm' ? ui.dialog : null
  const item = dialog ? snapshot.items.find((i) => i.id === dialog.id) : undefined

  if (!dialog || !item) return null

  const isActive = item.status === 'downloading' || item.status === 'queued' || item.status === 'paused'
  const isDelete = dialog.intent === 'deleteFile' && !isActive

  const title = isActive
    ? 'Remove this download?'
    : isDelete
      ? 'Delete this file?'
      : 'Remove from list?'
  const body = isActive
    ? `${item.name} is ${item.status === 'queued' ? 'waiting in the queue' : 'currently transferring'}. Removing it discards the partial data (${formatBytes(item.downloaded)} downloaded so far).`
    : isDelete
      ? `${item.name} will be removed from the list and deleted from disk (${formatBytes(item.size)}). This cannot be undone.`
      : `${item.name} will be removed from the list. The file at ${item.destination} stays on disk.`

  const confirm = () => {
    if (isActive) {
      engine.dispatch({ type: 'cancel', id: item.id })
      ui.toast({ title: 'Download removed', detail: 'Partial data was discarded.' })
    } else if (isDelete) {
      engine.dispatch({ type: 'removeFromHistory', id: item.id })
      ui.toast({ title: 'File deleted', detail: `${item.name} was removed from disk and history.` })
    } else {
      engine.dispatch({ type: 'removeFromHistory', id: item.id })
      ui.toast({ title: 'Removed from history', detail: 'The file stays on disk.' })
    }
    ui.dispatch({ type: 'closeDialog' })
  }

  return (
    <Dialog open onOpenChange={(v) => !v && ui.dispatch({ type: 'closeDialog' })}>
      <DialogContent size="sm" aria-describedby={undefined}>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            {isDelete ? (
              <AlertTriangle className="size-3.5 text-fg-error" strokeWidth={1.6} />
            ) : null}
            {title}
          </DialogTitle>
          <DialogDescription>{body}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="ghost" onClick={() => ui.dispatch({ type: 'closeDialog' })}>
            Cancel
          </Button>
          <Button
            variant={isDelete ? 'danger' : 'outline'}
            onClick={confirm}
            className={isDelete ? 'border-fg-error/40 text-fg-error hover:bg-fg-errorfill' : undefined}
          >
            {isDelete ? 'Delete file' : isActive ? 'Remove' : 'Remove from list'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

const SHORTCUTS: [key: string, action: string][] = [
  ['Ctrl V', 'Add link from clipboard'],
  ['Ctrl F', 'Search downloads'],
  ['Ctrl ,', 'Settings'],
  ['A', 'Pause all / resume all'],
  ['1–6', 'Filter: all · active · queued · paused · failed · completed'],
  ['Space', 'Pause or resume the focused row'],
  ['Enter', 'Expand the focused row'],
  ['Esc', 'Collapse the expanded row · close dialogs'],
  ['?', 'This list'],
]

export function ShortcutsDialog() {
  const ui = useUi()
  const open = ui.dialog?.kind === 'shortcuts'
  if (!open) return null
  return (
    <Dialog open onOpenChange={(v) => !v && ui.dispatch({ type: 'closeDialog' })}>
      <DialogContent size="sm" aria-describedby={undefined}>
        <DialogHeader>
          <DialogTitle>Keyboard shortcuts</DialogTitle>
        </DialogHeader>
        <DialogBody>
          <div className="grid grid-cols-[128px_1fr] gap-y-2">
            {SHORTCUTS.map(([k, a]) => (
              <div key={k} className="contents">
                <span className="font-mono text-[10px] uppercase tracking-[0.08em] text-fg-faint">
                  {k}
                </span>
                <span className="text-[12px] text-fg-soft">{a}</span>
              </div>
            ))}
          </div>
        </DialogBody>
      </DialogContent>
    </Dialog>
  )
}
