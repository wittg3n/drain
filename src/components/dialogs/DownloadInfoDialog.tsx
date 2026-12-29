import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowDown, ArrowLeft, ArrowRight, Clock, Link2, X } from 'lucide-react'
import {
  Dialog, DialogBody, DialogContent, DialogFooter, DialogHeader, DialogSeparator, DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Textarea, Input } from '@/components/ui/input'
import { categoryOf, FileTypeIcon } from '@/components/FileTypeIcon'
import { FolderField } from '@/components/FolderField'
import { StorageIndicator } from '@/components/StorageIndicator'
import { AdvancedDownloadOptions, defaultAdvanced } from '@/components/AdvancedDownloadOptions'
import { useUi } from '@/components/uiStore'
import { useEngine, useEngineSnapshot } from '@/engine/useEngine'
import { probeUrl, sanitizeName } from '@/engine/engine'
import { storageFor, fits } from '@/engine/storage'
import { useSettings } from '@/lib/motionPreference'
import { formatBytes, parseSpeedLimit } from '@/lib/format'

const categories = {
  file: 'General', video: 'Video', audio: 'Audio', archive: 'Compressed',
  document: 'Documents', image: 'Images',
}

function parseLinks(text: string) {
  return text.split('\n').flatMap((raw, index) => {
    const url = raw.trim()
    if (!url) return []
    return [{ url, line: index + 1, metadata: /\s/.test(url) ? null : probeUrl(url) }]
  })
}

export function DownloadInfoDialog({ initialText = '' }: { initialText?: string }) {
  const ui = useUi()
  const engine = useEngine()
  const snapshot = useEngineSnapshot()
  const { settings, update } = useSettings()
  const [text, setText] = useState(initialText)
  const links = useMemo(() => parseLinks(text), [text])
  const invalid = links.filter(link => !link.metadata)
  const valid = links.length > 0 && !invalid.length
  const [review, setReview] = useState(valid)
  const [name, setName] = useState(links[0]?.metadata?.name ?? '')
  const [category, setCategory] = useState<string>(links.length > 1 ? 'General' : categories[categoryOf(name)])
  const [description, setDescription] = useState('')
  const [folder, setFolder] = useState<string | null>(null)
  const [remember, setRemember] = useState<boolean | null>(null)
  const [advanced, setAdvanced] = useState(() => ({
    ...defaultAdvanced(), connections: settings.maxConnections, conflict: settings.conflictPolicy,
  }))
  const [advancedOpen, setAdvancedOpen] = useState(false)
  const submitted = useRef(false)
  const nameInput = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (review) nameInput.current?.focus()
  }, [review])
  const multi = links.length > 1
  const remembered = settings.categoryFolders[category]
  const destination = folder ?? remembered ?? settings.defaultDestination
  const saveFolder = remember ?? !!remembered
  const knownBytes = links.reduce((sum, link) => sum + (link.metadata?.size ?? 0), 0)
  const size = links.every(l => l.metadata?.size != null) ? knownBytes : null
  const nameInvalid = !multi && (!name.trim() || sanitizeName(name) !== name.trim() ||
    /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\.|$)|\.$/i.test(name.trim()))
  const limit = advanced.limitOn ? parseSpeedLimit(advanced.limitText) : null
  const limitInvalid = advanced.limitOn && limit === null
  const scheduled = advanced.startMode === 'later'
  const canSave = valid && !nameInvalid && destination.trim() && !limitInvalid &&
    (!scheduled || !!advanced.scheduleAt) && fits(storageFor(destination.trim()).free, knownBytes)
  const duplicate = !multi && snapshot.items.find(item =>
    item.name.toLowerCase() === name.trim().toLowerCase() &&
    item.destination.toLowerCase() === destination.trim().toLowerCase())
  const close = () => ui.dispatch({ type: 'closeDialog' })

  function proceed() {
    if (!valid) return
    const suggested = links[0].metadata!.name
    setName(suggested)
    setCategory(multi ? 'General' : categories[categoryOf(suggested)])
    setRemember(null)
    setFolder(null)
    setReview(true)
  }

  function commit(later: boolean) {
    if (!canSave || submitted.current) return
    submitted.current = true
    let scheduledAt: number | null = null
    if (scheduled) {
      const [h, m] = advanced.scheduleAt.split(':').map(Number)
      const date = new Date()
      date.setHours(h, m, 0, 0)
      if (date.getTime() <= Date.now()) date.setDate(date.getDate() + 1)
      scheduledAt = date.getTime()
    }
    const start = !later && advanced.startMode === 'now'
    const before = new Set(snapshot.items.map(item => item.id))
    engine.dispatch({
      type: 'add', urls: links.map(link => link.url),
      options: {
        destination: destination.trim(), speedLimit: limit, priority: advanced.priority,
        startImmediately: start, scheduledAt, customName: multi ? null : name.trim(),
        maxConnections: advanced.connections, category, description: description.trim(),
        conflict: advanced.conflict,
      },
    })
    const added = engine.getSnapshot().items.filter(item => !before.has(item.id))
    if (saveFolder || remembered) {
      const categoryFolders = { ...settings.categoryFolders }
      if (saveFolder) categoryFolders[category] = destination.trim()
      else delete categoryFolders[category]
      update({ categoryFolders })
    }
    if (start && added.length && settings.showTransferWindow) {
      ui.dispatch({ type: 'openDialog', dialog: { kind: 'transfer', id: added[0].id } })
    } else close()
    if (!start || added.length !== 1 || multi || !settings.showTransferWindow) {
      ui.toast({
        title: added.length ? `${added.length} download${added.length === 1 ? '' : 's'} added` : 'Duplicates skipped',
        detail: added.length ? scheduled ? `Scheduled for ${advanced.scheduleAt}` : start ? added[0].name : 'Paused until you press Resume.' : undefined,
      })
    }
  }

  return (
    <Dialog open onOpenChange={v => !v && close()}>
      <DialogContent size={review ? 'xl' : 'lg'} aria-describedby={undefined}>
        <DialogHeader className="px-6 py-4">
          {review && <Button size="icon-sm" aria-label="Back to links" onClick={() => setReview(false)}><ArrowLeft /></Button>}
          <DialogTitle className="mr-auto text-[19px]">{review ? 'Download file info' : 'Add link'}</DialogTitle>
          <Button size="icon-sm" aria-label="Close" onClick={close}><X /></Button>
        </DialogHeader>
        <DialogSeparator />
        {!review ? (
          <>
            <DialogBody className="px-6 py-5">
              <label htmlFor="add-links" className="text-[13px] text-fg-soft">Download links</label>
              <Textarea id="add-links" autoFocus value={text} onChange={e => setText(e.target.value)}
                rows={4} className="mt-2 text-[14px]" placeholder="Paste one URL per line"
                aria-invalid={!!invalid.length}
                onKeyDown={e => {
                  if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); proceed() }
                }} />
              <p className="mt-2 text-[12px] text-fg-mute">
                {invalid.length ? <span className="text-fg-error">Check line {invalid.map(l => l.line).join(', ')}. Enter one HTTP or HTTPS link per line.</span>
                  : multi ? `${links.length} links ready to review` : 'Press Ctrl + Enter to review the file before downloading.'}
              </p>
            </DialogBody>
            <DialogFooter className="justify-end px-6">
              <Button size="lg" onClick={close}>Cancel</Button>
              <Button size="lg" variant="primary" disabled={!valid} onClick={proceed}>Continue <ArrowRight /></Button>
            </DialogFooter>
          </>
        ) : (
          <>
            <DialogBody className="av-fade-in space-y-4 px-6 py-4" key="info">
              <div className="flex items-center gap-3">
                <FileTypeIcon name={multi ? '' : name} size={38} className="shrink-0 text-fg-soft" />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[15px] font-medium" title={name}>
                    {multi ? `${links.length} files` : name || 'Untitled'}
                  </div>
                  <div className="mt-1 flex items-center gap-1.5 text-[12px] text-fg-mute">
                    <Link2 className="size-3.5 shrink-0" />
                    <span className="truncate select-text" title={links[0].url}>{multi ? 'One destination for all files' : links[0].url}</span>
                  </div>
                </div>
                <span className="numeric text-[18px] font-medium">{size === null ? 'Size unknown' : formatBytes(size)}</span>
              </div>
              {multi && <div className="max-h-24 overflow-auto border-y border-ln-900 py-1">
                {links.map(({ url, metadata, line }) => <div key={line} className="flex gap-4 py-1 text-[12px] text-fg-soft">
                  <span title={url} className="flex-1 truncate">{metadata?.name}</span><span>{formatBytes(metadata?.size ?? null)}</span>
                </div>)}
              </div>}
              <div className="grid grid-cols-[96px_minmax(0,1fr)] items-center gap-x-3 gap-y-3 text-[13px] text-fg-soft">
                {!multi && <>
                  <label htmlFor="file-name">File name</label>
                  <Input ref={nameInput} id="file-name" value={name} onChange={e => setName(e.target.value)} aria-invalid={nameInvalid} className="h-10" />
                  {nameInvalid && <p className="col-start-2 text-[12px] text-fg-error">Enter a valid file name without a folder path.</p>}
                  {duplicate && <p className="col-start-2 text-[12px]">A file with this name exists. {
                    advanced.conflict === 'skip' ? 'It will be skipped.' : advanced.conflict === 'overwrite' && duplicate.status === 'completed'
                      ? 'The completed entry will be replaced.' : 'A number will be added to the new name.'}</p>}
                </>}
                <label htmlFor="category">Category</label>
                <select id="category" className="h-10 rounded-[5px] border border-ln-700 bg-ink-900 px-2 text-fg" value={category}
                  onChange={e => { setCategory(e.target.value); setFolder(null); setRemember(null) }}>
                  {Object.values(categories).map(c => <option key={c}>{c}</option>)}
                </select>
                <label htmlFor="save-to">Save to</label>
                <FolderField id="save-to" label="Save to" value={destination} onChange={setFolder}
                  recent={[settings.defaultDestination, ...snapshot.settings.recentDestinations]} />
                <label className="col-start-2 flex items-center gap-2 text-[12px]">
                  <input type="checkbox" className="accent-white" checked={saveFolder} onChange={e => setRemember(e.target.checked)} />
                  Remember this folder for {category}
                </label>
                <label htmlFor="description">Description</label>
                <Input id="description" className="h-10" placeholder="Optional" value={description}
                  onChange={e => setDescription(e.target.value)} maxLength={500} />
              </div>
              <div className="flex items-center justify-between gap-2">
                <StorageIndicator destination={destination.trim()} required={knownBytes} className="mt-0" />
                <span className="text-[12px] text-fg-mute">Simulated transfer</span>
              </div>
              <AdvancedDownloadOptions values={advanced} onChange={patch => setAdvanced(v => ({ ...v, ...patch }))}
                open={advancedOpen} onOpenChange={setAdvancedOpen} />
              {limitInvalid && <p role="alert" className="text-[12px] text-fg-error">Enter a positive speed limit or switch it off.</p>}
            </DialogBody>
            <DialogFooter className="px-6 py-4">
              <Button size="lg" onClick={close}>Cancel</Button>
              <div className="flex items-center gap-2">
                {advanced.startMode === 'now' && <Button disabled={!canSave} size="lg" variant="outline" onClick={() => commit(true)}>
                  <Clock /> Download later
                </Button>}
                <Button disabled={!canSave} size="lg" variant="primary" onClick={() => commit(false)}>
                  {scheduled ? <Clock /> : <ArrowDown />}
                  {scheduled ? `Schedule for ${advanced.scheduleAt}` : advanced.startMode === 'paused' ? 'Add paused' : 'Start download'}
                </Button>
              </div>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}
