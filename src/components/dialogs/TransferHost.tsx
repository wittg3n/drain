import { useCallback, useEffect, useRef, useState } from 'react'
import { invoke, isTauri } from '@tauri-apps/api/core'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { useUi } from '@/components/uiStore'
import { useEngine, useEngineSnapshot } from '@/engine/useEngine'
import { TransferPanel, type TransferAction } from './TransferPanel'
import type { DownloadItem } from '@/engine/types'

// Detached windows share the parent engine. A window subscribes to one ID
// and can only control that transfer, never the global queue or settings.
const sessionId = Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-')
const channelName = (session: string) => 'drain-transfers-' + session
type Message =
  | { kind: 'watch' | 'leave'; id: string }
  | { kind: 'action'; id: string; action: TransferAction }
  | { kind: 'snapshot'; id: string; item: DownloadItem | null }

export function TransferHost() {
  const ui = useUi()
  const engine = useEngine()
  const { items } = useEngineSnapshot()
  const id = ui.dialog?.kind === 'transfer' ? ui.dialog.id : null
  const item = items.find(row => row.id === id)
  const [fallback, setFallback] = useState(false)
  const close = useCallback(() => ui.dispatch({ type: 'closeDialog' }), [ui.dispatch])
  const toast = ui.toast

  useEffect(() => {
    const channel = new BroadcastChannel(channelName(sessionId))
    const watching = new Set<string>()
    const done = new Set(engine.getSnapshot().items.filter(i => i.status === 'completed').map(i => i.id))
    const publish = () => {
      const current = engine.getSnapshot().items
      for (const row of current) {
        if (row.status !== 'completed' || done.has(row.id)) continue
        done.add(row.id)
        if (row.notifyWhenDone) toast({ title: 'Download completed', detail: row.name })
      }
      for (const id of watching) {
        const item = current.find(row => row.id === id) ?? null
        channel.postMessage({ kind: 'snapshot', id, item })
        if (!item) watching.delete(id)
      }
    }
    const unsubscribe = engine.subscribe(publish)
    channel.onmessage = ({ data }: MessageEvent<Message>) => {
      if (data.kind === 'watch') {
        watching.add(data.id)
        publish()
      } else if (data.kind === 'leave') watching.delete(data.id)
      else if (data.kind === 'action' && watching.has(data.id) && data.action.id === data.id &&
        ['pause', 'startNow', 'cancel', 'retry', 'setSpeedLimit', 'completion'].includes(data.action.type)) {
        engine.dispatch(data.action)
      }
    }
    return () => { unsubscribe(); channel.close() }
  }, [engine, toast])

  useEffect(() => {
    if (!id) { setFallback(false); return }
    if (!item) { close(); return }
    if (!isTauri()) return
    let active = true
    invoke('open_transfer', { id, session: sessionId }).then(
      () => { if (active) close() },
      () => { if (active) setFallback(true) },
    )
    return () => { active = false }
  }, [id, item, close])

  if (!item || (isTauri() && !fallback)) return null

  function popOut(id: string) {
    const url = new URL(location.href)
    url.search = new URLSearchParams({ transfer: id, session: sessionId }).toString()
    const popup = window.open(url, 'drain-' + id, 'popup,width=610,height=546')
    if (popup) { popup.focus(); close() }
    else toast({ title: 'Popup blocked', detail: 'Keep using the status window here.' })
  }

  return (
    <Dialog open onOpenChange={v => !v && close()}>
      <DialogContent size="xl" className="max-w-[610px]" aria-describedby={undefined}>
        <DialogTitle className="sr-only">Download status</DialogTitle>
        <TransferPanel item={item} close={close} popOut={isTauri() ? undefined : () => popOut(item.id)}
          send={action => engine.dispatch(action)} />
      </DialogContent>
    </Dialog>
  )
}

function closeWindow() {
  if (isTauri()) void invoke('close_transfer')
  else window.close()
}

export function TransferPage({ id, session }: { id: string; session: string }) {
  const [item, setItem] = useState<DownloadItem | null>(null)
  const [offline, setOffline] = useState(false)
  const channel = useRef<BroadcastChannel | null>(null)
  useEffect(() => {
    const port = new BroadcastChannel(channelName(session))
    channel.current = port
    const leave = () => port.postMessage({ kind: 'leave', id })
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') closeWindow() }
    const disconnected = () => setOffline(true)
    let timeout = window.setTimeout(disconnected, 5000)
    port.onmessage = ({ data }: MessageEvent<Message>) => {
      if (data.kind !== 'snapshot' || data.id !== id) return
      window.clearTimeout(timeout)
      if (!data.item) { closeWindow(); return }
      timeout = window.setTimeout(disconnected, 5000)
      setOffline(false)
      setItem(data.item)
      document.title = data.item.name + ' · drain'
    }
    window.addEventListener('pagehide', leave)
    window.addEventListener('keydown', key)
    port.postMessage({ kind: 'watch', id })
    return () => {
      window.clearTimeout(timeout)
      window.removeEventListener('pagehide', leave)
      window.removeEventListener('keydown', key)
      leave()
      port.close()
    }
  }, [id, session])
  return (
    <main className="flex h-screen min-h-0 flex-col overflow-hidden bg-ink-900">
      {offline ? <div className="m-auto text-center text-fg-soft">
        <p>Lost contact with the Downloads window.</p>
        <button className="mt-4 underline" onClick={closeWindow}>Close</button>
      </div> : item ? <TransferPanel item={item} close={closeWindow}
        send={action => channel.current?.postMessage({ kind: 'action', id, action })} />
        : <p className="m-auto text-fg-mute">Connecting to Downloads…</p>}
    </main>
  )
}
