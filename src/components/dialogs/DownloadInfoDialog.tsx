import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowDown, ArrowRight, Clock, Copy, Pencil, X } from 'lucide-react'
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogSeparator,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Textarea, Input } from '@/components/ui/input'
import { FileTypeIcon } from '@/components/FileTypeIcon'
import { DestinationSelector } from '@/components/DestinationSelector'
import { StorageIndicator } from '@/components/StorageIndicator'
import {
  AdvancedDownloadOptions,
  defaultAdvanced,
  type AdvancedValues,
} from '@/components/AdvancedDownloadOptions'
import { useUi } from '@/components/uiStore'
import { useEngine, useEngineSnapshot } from '@/engine/useEngine'
import { extractUrls, probeUrl } from '@/engine/engine'
import { storageFor, fits } from '@/engine/storage'
import { useSettings } from '@/lib/motionPreference'
import { formatBytes, hostFromUrl, parseSpeedLimit } from '@/lib/format'
import type { AddDownloadOptions } from '@/engine/types'
import { cn } from '@/lib/utils'

/*
  Add link — one dialog, two states.

  State 1 collects links: a focused, empty, multiline field, a Ctrl+V hint,
  Cancel and Continue. Continue stays disabled until at least one line is a
  valid URL, and invalid lines are flagged individually rather than being
  dropped silently. Nothing is ever submitted automatically, and pasting is
  an ordinary textarea edit — the app never reads the clipboard itself, so
  it cannot trigger a permission prompt.

  State 2 is the existing confirmation: file identity, destination, storage,
  optional advanced settings, then Download later or Start download. Back
  returns to state 1 with the links intact.

  A link supplied directly (from a browser hand-off, for example) opens
  straight into state 2.
*/

type Stage = 'links' | 'confirm'

export function DownloadInfoDialog() {
  const ui = useUi()
  const engine = useEngine()
  const snapshot = useEngineSnapshot()
  const { settings } = useSettings()
  const open = ui.dialog?.kind === 'add'
  const initialText = ui.dialog?.kind === 'add' ? ui.dialog.initialText : undefined

  const [stage, setStage] = useState<Stage>('links')
  const [text, setText] = useState('')
  const [customName, setCustomName] = useState('')
  const [renaming, setRenaming] = useState(false)
  const [destination, setDestination] = useState(snapshot.settings.defaultDestination)
  const [advanced, setAdvanced] = useState<AdvancedValues>(defaultAdvanced)
  const [advancedOpen, setAdvancedOpen] = useState(false)
  const [copied, setCopied] = useState(false)
  const linkRef = useRef<HTMLTextAreaElement>(null)
  const nameRef = useRef<HTMLInputElement>(null)

  /*
    Opening reads nothing. The field starts empty and focused, the way the
    design shows it — there is deliberately no clipboard access here, none
    on mount, none on rerender, and none anywhere else in the app.
  */
  useEffect(() => {
    if (!open) return
    setText(initialText ?? '')
    setStage(initialText && extractUrls(initialText).length > 0 ? 'confirm' : 'links')
    setCustomName('')
    setRenaming(false)
    setAdvanced(defaultAdvanced())
    setAdvancedOpen(false)
    setCopied(false)
    setDestination(snapshot.settings.defaultDestination)
    const t = window.setTimeout(() => {
      // focus whichever control the opening state puts first
      if (initialText && extractUrls(initialText).length > 0) nameRef.current?.focus()
      else linkRef.current?.focus()
    }, 60)
    return () => window.clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  /* ---- link parsing, per line, so invalid lines can be named ---- */
  const lines = useMemo(() => {
    return text.split('\n').map((raw, index) => {
      const value = raw.trim()
      const valid = value === '' ? null : extractUrls(value).length > 0
      return { index, raw, value, valid }
    })
  }, [text])

  const urls = useMemo(() => extractUrls(text), [text])
  const invalidLines = lines.filter((l) => l.valid === false)
  const canContinue = urls.length > 0 && invalidLines.length === 0

  const primary = urls.length > 0 ? urls[0] : null
  const multi = urls.length > 1

  /* ---- metadata for the confirmation state ---- */
  const metadata = useMemo(() => (primary ? probeUrl(primary, undefined) : null), [primary])

  const resolvedName = useMemo(() => {
    if (!metadata) return ''
    if (customName.trim()) return customName.trim()
    return metadata.name
  }, [metadata, customName])

  const size = metadata?.size ?? null

  const taken = useMemo(
    () => new Set(snapshot.items.map((i) => i.name.toLowerCase())),
    [snapshot],
  )
  const duplicate = resolvedName !== '' && taken.has(resolvedName.toLowerCase())

  const limitValue = advanced.limitOn ? parseSpeedLimit(advanced.limitText) : null
  const limitInvalid =
    advanced.limitOn && advanced.limitText.trim() !== '' && limitValue === null

  const { free } = storageFor(destination)
  const noSpace = size !== null && !fits(free, size)
  const canStart = !!primary && !limitInvalid && !noSpace

  useEffect(() => {
    if (renaming) nameRef.current?.select()
  }, [renaming])

  if (!open) return null

  const close = () => ui.dispatch({ type: 'closeDialog' })

  /*
    One submission path. A guard flag prevents a double press (or a fast
    Enter) from adding the same links twice.
  */
  let submitted = false
  const commit = (startMode: 'now' | 'later') => {
    if (submitted || !canStart || !primary) return
    submitted = true

    let scheduledAt: number | null = null
    if (startMode === 'later' || advanced.startMode === 'later') {
      const now = new Date()
      const [h, m] = advanced.scheduleAt.split(':').map((v) => parseInt(v, 10))
      const at = new Date(now)
      at.setHours(h || 0, m || 0, 0, 0)
      if (at.getTime() <= now.getTime()) at.setDate(at.getDate() + 1)
      scheduledAt = at.getTime()
    }

    const options: AddDownloadOptions = {
      destination: destination !== snapshot.settings.defaultDestination ? destination : null,
      speedLimit: limitValue,
      priority: advanced.priority,
      startImmediately: startMode !== 'later' && advanced.startMode !== 'paused',
      scheduledAt,
      customName: renaming && customName.trim() && !multi ? customName.trim() : null,
      maxConnections: advanced.connections,
      sizeHint: size,
    }

    engine.dispatch({ type: 'add', urls, options })
    close()
    ui.toast({
      title: urls.length === 1 ? 'Added to queue' : `${urls.length} links added to queue`,
      detail:
        startMode === 'later'
          ? `Will start at ${advanced.scheduleAt}`
          : advanced.startMode === 'paused'
            ? 'Added paused'
            : undefined,
    })
  }

  return (
    <Dialog open onOpenChange={(v) => !v && close()}>
      <DialogContent
        size="xl"
        aria-describedby={undefined}
        onOpenAutoFocus={(e) => e.preventDefault()}
        onKeyDown={(e) => {
          // Enter continues or starts; it must never fire while the user is
          // typing a newline into the multi-line link field.
          const el = e.target as HTMLElement
          if (e.key !== 'Enter' || e.shiftKey) return
          if (el.tagName === 'TEXTAREA') {
            if (e.metaKey || e.ctrlKey) {
              e.preventDefault()
              if (stage === 'links' && canContinue) setStage('confirm')
              else if (stage === 'confirm') commit('now')
            }
            return
          }
          if (renaming) return
          e.preventDefault()
          if (stage === 'links' && canContinue) setStage('confirm')
          else if (stage === 'confirm') commit('now')
        }}
      >
        <DialogHeader>
          <DialogTitle className="mr-auto">
            {stage === 'links' ? 'Add link' : 'Download file'}
          </DialogTitle>
          <button
            type="button"
            aria-label="Close"
            onClick={close}
            className="-mr-1 rounded-[5px] p-1.5 text-fg-mute transition-colors duration-hover ease-out hover:bg-ink-750 hover:text-fg"
          >
            <X className="size-4" strokeWidth={1.75} />
          </button>
        </DialogHeader>
        <DialogSeparator />

        {/* ---------------- state 1 · links ---------------- */}
        {stage === 'links' && (
          <>
            <DialogBody className="pt-6">
              <label
                htmlFor="add-links"
                className="text-[15px] font-medium text-fg"
              >
                Download links
              </label>
              <Textarea
                id="add-links"
                ref={linkRef}
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder="Paste one URL per line"
                rows={5}
                className="mt-3 text-[14px]"
                aria-describedby="add-links-help"
                aria-invalid={invalidLines.length > 0}
              />
              <div
                id="add-links-help"
                className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2"
              >
                <span className="flex items-center gap-1.5">
                  <Kbd>Ctrl</Kbd>
                  <span className="text-[13px] text-fg-faint">+</span>
                  <Kbd>V</Kbd>
                </span>
                <span className="text-[13px] text-fg-mute">to paste</span>
                {urls.length > 1 && (
                  <span className="numeric text-[13px] text-fg-mute">
                    · {urls.length} links recognised
                  </span>
                )}
              </div>

              {invalidLines.length > 0 && (
                <div className="mt-4 rounded-[6px] border border-ln-700 px-4 py-3">
                  <p className="text-[13px] text-fg-soft">
                    {invalidLines.length === 1
                      ? 'One line is not a valid link:'
                      : `${invalidLines.length} lines are not valid links:`}
                  </p>
                  <ul className="mt-2 space-y-1">
                    {invalidLines.slice(0, 4).map((l) => (
                      <li key={l.index} className="numeric truncate font-mono text-[11px] text-fg-error">
                        line {l.index + 1}: {l.value || '(empty)'}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </DialogBody>

            <DialogFooter>
              <Button variant="ghost" size="lg" onClick={close} className="text-[14px]">
                Cancel
              </Button>
              <button
                type="button"
                disabled={!canContinue}
                onClick={() => setStage('confirm')}
                className={cn(
                  'inline-flex h-[42px] items-center gap-2.5 rounded-[6px] px-5',
                  'bg-fg-action text-[14px] font-medium text-fg-onaction',
                  'transition-colors duration-hover ease-out',
                  canContinue
                    ? 'hover:bg-white active:bg-[#e2e2e2]'
                    : 'cursor-not-allowed opacity-40',
                )}
              >
                Continue
                <ArrowRight className="size-[17px]" strokeWidth={2} />
              </button>
            </DialogFooter>
          </>
        )}

        {/* ---------------- state 2 · confirmation ---------------- */}
        {stage === 'confirm' && primary && (
          <>
            <DialogBody className="pt-6">
              <div className="flex items-start gap-5">
                <FileTypeIcon name={resolvedName} size={44} className="mt-0.5 text-fg-soft" />

                <div className="min-w-0 flex-1">
                  {renaming ? (
                    <input
                      ref={nameRef}
                      value={customName || resolvedName}
                      onChange={(e) => setCustomName(e.target.value)}
                      onBlur={() => setRenaming(false)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === 'Escape') {
                          e.stopPropagation()
                          setRenaming(false)
                        }
                      }}
                      className="w-full rounded-[5px] border border-ln-500 bg-ink-750 px-2 py-1 text-[15px] font-medium text-fg outline-none"
                      aria-label="File name"
                    />
                  ) : (
                    <div className="flex min-w-0 items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setCustomName(resolvedName)
                          setRenaming(true)
                        }}
                        className="min-w-0 truncate text-left text-[15px] font-medium text-fg transition-colors duration-hover hover:text-white"
                        title={`${resolvedName} — click to rename`}
                      >
                        {resolvedName}
                      </button>
                      <button
                        type="button"
                        aria-label="Rename file"
                        title="Rename file"
                        onClick={() => {
                          setCustomName(resolvedName)
                          setRenaming(true)
                        }}
                        className="shrink-0 rounded-[4px] p-1 text-fg-mute transition-colors duration-hover ease-out hover:text-fg"
                      >
                        <Pencil className="size-3.5" strokeWidth={1.75} />
                      </button>
                    </div>
                  )}

                  <div className="mt-1.5 flex min-w-0 items-center gap-2">
                    <span className="truncate text-[13px] text-fg-mute">
                      {hostFromUrl(primary)}
                    </span>
                    <button
                      type="button"
                      aria-label="Copy link"
                      title="Copy link"
                      onClick={() => {
                        navigator.clipboard?.writeText(primary).then(
                          () => {
                            setCopied(true)
                            window.setTimeout(() => setCopied(false), 1400)
                          },
                          () => ui.toast({ title: 'Could not copy link' }),
                        )
                      }}
                      className={cn(
                        'shrink-0 rounded-[4px] p-1 transition-colors duration-hover ease-out',
                        copied ? 'text-fg' : 'text-fg-mute hover:text-fg',
                      )}
                    >
                      <Copy className="size-3.5" strokeWidth={1.75} />
                    </button>
                  </div>

                  {multi && (
                    <p className="mt-2 text-[12px] text-fg-mute">
                      {urls.length} links — the remaining ones use their own detected names.
                    </p>
                  )}
                </div>

                <div className="shrink-0 pl-4 text-right">
                  <div className="numeric text-[22px] font-semibold leading-none tracking-[-0.02em] text-fg">
                    {size === null ? 'Unknown' : formatBytes(size)}
                  </div>
                  {size === null && (
                    <div className="mt-2 text-[12px] text-fg-mute">size not reported</div>
                  )}
                </div>
              </div>

              {duplicate && (
                <div className="mt-5 rounded-[6px] border border-ln-700 px-4 py-3">
                  <p className="text-[13px] text-fg-soft">
                    A file named <span className="text-fg">{resolvedName}</span> is already in
                    this list.
                  </p>
                  <div className="mt-2.5 flex items-center gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        const dot = resolvedName.lastIndexOf('.')
                        const base = dot > 0 ? resolvedName.slice(0, dot) : resolvedName
                        const ext = dot > 0 ? resolvedName.slice(dot) : ''
                        setCustomName(`${base} (2)${ext}`)
                      }}
                    >
                      Keep both
                    </Button>
                    <Button variant="quiet" size="sm" onClick={() => commit('now')}>
                      Add anyway
                    </Button>
                  </div>
                </div>
              )}

              <div className="mt-7">
                <span className="font-mono text-[11px] uppercase tracking-[0.1em] text-fg-mute">
                  Save to
                </span>
                <DestinationSelector
                  value={destination}
                  defaultDestination={snapshot.settings.defaultDestination}
                  recent={snapshot.settings.recentDestinations}
                  onChange={setDestination}
                  onBrowse={() =>
                    ui.toast({
                      title: 'Choose a folder',
                      detail: 'In the packaged app this opens the system directory picker.',
                    })
                  }
                />
                <StorageIndicator destination={destination} required={size} />
              </div>

              <div className="mt-7">
                <AdvancedDownloadOptions
                  values={advanced}
                  onChange={(patch) => setAdvanced((v) => ({ ...v, ...patch }))}
                  open={advancedOpen}
                  onOpenChange={setAdvancedOpen}
                />
              </div>
            </DialogBody>

            <DialogFooter>
              <div className="flex items-center gap-2">
                <Button
                  variant="quiet"
                  size="lg"
                  onClick={() => setStage('links')}
                  className="text-[14px] text-fg-mute hover:text-fg"
                >
                  Back
                </Button>
                <Button variant="ghost" size="lg" onClick={close} className="text-[14px]">
                  Cancel
                </Button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="ghost"
                  size="lg"
                  disabled={!canStart}
                  onClick={() => commit('later')}
                  className="gap-2 text-[14px] text-fg-soft hover:text-fg"
                >
                  <Clock className="size-4" strokeWidth={1.75} />
                  Download later
                </Button>
                <button
                  type="button"
                  disabled={!canStart}
                  onClick={() => commit('now')}
                  className={cn(
                    'inline-flex h-[42px] items-center gap-2.5 rounded-[6px] px-5',
                    'bg-fg-action text-[14px] font-medium text-fg-onaction',
                    'transition-colors duration-hover ease-out',
                    canStart
                      ? 'hover:bg-white active:bg-[#e2e2e2]'
                      : 'cursor-not-allowed opacity-40',
                  )}
                >
                  <ArrowDown className="size-[17px]" strokeWidth={2} />
                  Start download
                </button>
              </div>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}

function Kbd({ children }: { children: React.ReactNode }) {
  return (
    <kbd className="rounded-[4px] border border-ln-700 bg-ink-850 px-1.5 py-0.5 font-mono text-[11px] text-fg-soft">
      {children}
    </kbd>
  )
}
