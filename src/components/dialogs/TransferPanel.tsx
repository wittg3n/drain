import { useEffect, useRef, useState } from 'react'
import { Check, ChevronDown, ExternalLink, Pause, Play, RotateCw, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { categoryOf, FileTypeIcon } from '@/components/FileTypeIcon'
import { SegmentedProgress } from '@/components/SegmentedProgress'
import { TransferSpeedGraph } from '@/components/TransferSpeedGraph'
import { formatBytes, formatClock, formatEta, formatSpeed, parseSpeedLimit } from '@/lib/format'
import { percent, remainingTime } from '@/engine/selectors'
import type { DownloadItem, EngineAction } from '@/engine/types'
import { cn } from '@/lib/utils'

export type TransferAction = Extract<EngineAction, {
  type: 'pause' | 'startNow' | 'retry' | 'cancel' | 'setSpeedLimit' | 'completion'
}>
const tabs = ['Download status', 'Speed limiter', 'On completion'] as const

export function TransferPanel({ item, send, close, popOut }: {
  item: DownloadItem
  send: (action: TransferAction) => void
  close: () => void
  popOut?: () => void
}) {
  const [tab, setTab] = useState<typeof tabs[number]>(tabs[0])
  const [details, setDetails] = useState(false)
  const detailRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (details) detailRef.current?.scrollIntoView({ block: 'start' })
  }, [details])
  const [cancel, setCancel] = useState(false)
  const [limit, setLimit] = useState(item.speedLimit ? String(item.speedLimit / 1e6) : '')
  const nextLimit = parseSpeedLimit(limit.trim() + ' MB')
  const { id, status } = item
  const progress = percent(item)
  const completed = status === 'completed'
  const running = status === 'downloading'
  const failed = status === 'failed'
  const state = item.transient ? 'Retrying…' : failed ? 'Failed' : completed ? 'Completed'
    : status === 'queued' && item.scheduledAt ? 'Scheduled for ' + formatClock(item.scheduledAt)
    : status === 'queued' ? 'Queued' : running ? 'Downloading' : 'Paused'
  const previous = useRef(status)
  useEffect(() => {
    if (completed && previous.current !== 'completed') {
      setCancel(false)
      if (item.closeWhenDone) close()
    }
    previous.current = status
  }, [status, item.closeWhenDone, completed, close])

  return (
    <>
      <header className="flex shrink-0 items-center gap-3 px-6 pb-3 pt-5">
        <FileTypeIcon name={item.name} size={36} className="shrink-0 text-fg-soft" />
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-[17px] font-medium tracking-tight" title={item.name}>{item.name}</h2>
          <div className="truncate select-text text-[12px] text-fg-mute" title={item.url}>{item.url}</div>
        </div>
        {popOut && <Button size="icon-sm" aria-label="Open separate window" title="Open separate window" onClick={popOut}><ExternalLink /></Button>}
        <Button size="icon-sm" aria-label="Close window" title="Close window" onClick={close}><X /></Button>
      </header>
      <nav className="flex shrink-0 gap-6 border-b border-ln-900 px-6" aria-label="Transfer options">
        {tabs.map(t => <button key={t} type="button" onClick={() => setTab(t)}
          aria-pressed={tab === t} className={cn(
            'relative py-3 text-[13px] transition-colors hover:text-fg',
            tab === t ? 'text-fg' : 'text-fg-mute',
          )}>
          {t}
          {tab === t && <span className="absolute inset-x-0 bottom-0 h-[2px] bg-fg" />}
        </button>)}
      </nav>
      <div className="dialog-body flex-1 px-6 pb-4 pt-4">
        <section className="mb-5">
          <div className="mb-3 flex items-end justify-between gap-2">
            <div className="min-w-0">
              <div key={state} className={cn('av-fade-label flex items-center gap-2 text-[14px]', failed && 'text-fg-error')}>
                {completed && <Check className="av-check size-4" />}{state}
              </div>
              <p className="numeric mt-1 text-[13px] text-fg-mute">
                {formatBytes(item.downloaded)} {item.size == null ? 'downloaded' : 'of ' + formatBytes(item.size)}
              </p>
            </div>
            <span className="numeric text-[31px] font-medium leading-none tracking-tight">
              {completed ? '100%' : progress !== null ? Math.min(99.9, progress) + '%' : '—'}
            </span>
          </div>
          <SegmentedProgress item={item} stretch />
          {failed && <p className="mt-2 text-[13px] text-fg-error">{item.error || 'The transfer stopped.'}</p>}
        </section>

        <div key={tab} className="av-fade-in">
          {tab === tabs[0] && <>
            <dl className="grid grid-cols-2 gap-x-6 gap-y-3 text-[13px]">
              <Fact label="Transfer rate" value={running ? formatSpeed(item.speed) : '—'} />
              <Fact label="Time left" value={completed ? 'Done' : formatEta(remainingTime(item)).replace(' left', '')} />
              <Fact label="Connections" value={item.connections + ' of ' + item.maxConnections} />
              <Fact label="Resume support" value={item.resumable ? 'Yes' : 'No'} />
              <Fact label="Category" value={item.category || categoryOf(item.name).replace(/^./, c => c.toUpperCase())} />
              <Fact label="Speed limit" value={item.speedLimit ? formatSpeed(item.speedLimit) : 'Unlimited'} />
              <Fact label="Save to" value={item.destination} wide />
              {item.description && <Fact label="Description" value={item.description} wide />}
            </dl>
            <button type="button" aria-expanded={details} onClick={() => setDetails(v => !v)}
              className="mt-4 flex w-full items-center gap-2 border-t border-ln-900 pt-3 text-[13px] text-fg-soft hover:text-fg">
              <ChevronDown className={cn('size-4 transition-transform', details && 'rotate-180')} />
              {details ? 'Hide details' : 'Show details'}
            </button>
            {details && <div ref={detailRef} className="av-rise mt-4">
              <TransferSpeedGraph item={item} />
              <ConnectionTable item={item} state={state} />
            </div>}
          </>}

          {tab === tabs[1] && <div className="space-y-4">
            <div className="flex justify-between gap-3 text-[13px]">
              <label htmlFor="transfer-limit">Maximum transfer rate</label>
              <span className="numeric text-fg-mute">{item.speedLimit ? formatSpeed(item.speedLimit) : 'Unlimited'}</span>
            </div>
            <div className="flex items-center gap-3">
              <Input id="transfer-limit" value={limit} type="number" step="any" min="0" placeholder="4"
                onChange={e => setLimit(e.target.value)} className="h-10 min-w-0 flex-1" />
              <span className="text-[13px] text-fg-mute">MB/s</span>
              <Button variant="outline" disabled={!nextLimit || completed}
                onClick={() => send({ type: 'setSpeedLimit', id, limit: nextLimit })}>Apply</Button>
              <Button disabled={!item.speedLimit || completed}
                onClick={() => { setLimit(''); send({ type: 'setSpeedLimit', id, limit: null }) }}>Unlimited</Button>
            </div>
            <p className="text-[12px] text-fg-mute">Applies only to this file. The overall speed limit still applies.</p>
          </div>}

          {tab === tabs[2] && <div className="space-y-5 text-[13px]">
            <label className="flex items-center justify-between gap-4">Show a message in Drain when finished
              <Switch checked={!!item.notifyWhenDone} disabled={completed}
                onCheckedChange={v => send({ type: 'completion', id, notifyWhenDone: v, closeWhenDone: !!item.closeWhenDone })} />
            </label>
            <label className="flex items-center justify-between gap-4">Close this window automatically
              <Switch checked={!!item.closeWhenDone} disabled={completed}
                onCheckedChange={v => send({ type: 'completion', id, closeWhenDone: v, notifyWhenDone: !!item.notifyWhenDone })} />
            </label>
          </div>}
        </div>
      </div>
      <footer className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-ln-900 px-6 py-4">
        {cancel && !completed ? <>
          <span className="mr-auto text-[13px] text-fg-soft">Discard this transfer?</span>
          <Button size="lg" onClick={() => setCancel(false)}>Keep</Button>
          <Button variant="danger" size="lg" onClick={() => { send({ type: 'cancel', id }); close() }}>Discard</Button>
        </> : <>
          <span className="mr-auto text-[12px] text-fg-mute">Simulated transfer</span>
          {!completed && <>
            <Button size="lg" variant="ghost" onClick={() => setCancel(true)}>Cancel</Button>
            <Button size="lg" variant="outline" disabled={item.transient && failed}
              onClick={() => send({ type: running ? 'pause' : failed ? 'retry' : 'startNow', id })}>
              {running ? <Pause /> : failed ? <RotateCw /> : <Play />}
              {running ? 'Pause' : failed ? 'Retry' : status === 'queued' ? 'Start now' : 'Resume'}
            </Button>
          </>}
          <Button size="lg" variant="primary" onClick={close}>{completed ? 'Done' : 'Hide'}</Button>
        </>}
      </footer>
    </>
  )
}

function Fact({ label, value, wide }: { label: string; value: string; wide?: boolean }) {
  return (
    <div className={cn('flex min-w-0 items-baseline justify-between gap-2', wide && 'col-span-2')}>
      <dt className="shrink-0 text-fg-mute">{label}</dt>
      <dd title={value} className="numeric min-w-0 select-text truncate text-right">{value}</dd>
    </div>
  )
}

// In this simulator, resumable downloads use equal byte ranges in parallel.
// Rounding the boundaries (instead of the lengths) preserves the exact total.
function ConnectionTable({ item, state }: { item: DownloadItem; state: string }) {
  const count = item.resumable ? item.maxConnections : 1
  const bytes = Math.floor(item.downloaded)
  const range = (n: number, i: number) => Math.floor(n * i / count)
  return (
    <table className="numeric mt-5 w-full table-fixed text-left text-[12px]">
      <caption className="mb-2 text-left text-fg-soft">Simulated connections</caption>
      <thead className="text-fg-mute"><tr>
        <th className="w-10 font-normal">No.</th><th className="font-normal">Start</th>
        <th className="font-normal">Received</th><th className="font-normal">Status</th>
      </tr></thead>
      <tbody>{Array.from({ length: count }, (_, i) =>
        <tr key={i} className="border-t border-ln-900">
          <td className="py-2">{i + 1}</td>
          <td>{item.size == null ? '—' : formatBytes(range(item.size, i))}</td>
          <td>{formatBytes(range(bytes, i + 1) - range(bytes, i))}</td>
          <td className="truncate">{state}</td>
        </tr>)}</tbody>
    </table>
  )
}
