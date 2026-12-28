import * as React from 'react'
import { ChevronRight } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { Segmented } from '@/components/ui/segmented'
import { FieldLabel } from '@/components/dialogs/FieldLabel'
import { formatSpeed, parseSpeedLimit } from '@/lib/format'
import type { Priority } from '@/engine/types'
import { cn } from '@/lib/utils'

/*
  AdvancedDownloadOptions — everything the download could be told, kept
  behind one disclosure. Collapsed by default, so the confirmation dialog
  stays a confirmation dialog; opening it expands the same surface rather
  than pushing the user into a separate settings window.

  Only settings the engine actually honours appear here.
*/

export type StartMode = 'now' | 'later' | 'paused'
export type ConflictPolicy = 'rename' | 'overwrite' | 'skip'
export type Category = 'general' | 'video' | 'audio' | 'archive' | 'document'

export interface AdvancedValues {
  limitOn: boolean
  limitText: string
  connections: number
  category: Category
  priority: Priority
  startMode: StartMode
  scheduleAt: string
  conflict: ConflictPolicy
}

export function defaultAdvanced(): AdvancedValues {
  return {
    limitOn: false,
    limitText: '',
    connections: 8,
    category: 'general',
    priority: 'normal',
    startMode: 'now',
    scheduleAt: '22:00',
    conflict: 'rename',
  }
}

const CONNECTIONS = [1, 2, 4, 8, 16]
const CONFLICTS: { value: ConflictPolicy; label: string }[] = [
  { value: 'rename', label: 'Rename' },
  { value: 'overwrite', label: 'Replace' },
  { value: 'skip', label: 'Skip' },
]

export function AdvancedDownloadOptions({
  values,
  onChange,
  open,
  onOpenChange,
}: {
  values: AdvancedValues
  onChange: (patch: Partial<AdvancedValues>) => void
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const limitValue = values.limitOn ? parseSpeedLimit(values.limitText) : null
  const limitInvalid =
    values.limitOn && values.limitText.trim() !== '' && limitValue === null

  return (
    <div className="border-t border-ln-900 pt-4">
      <button
        type="button"
        onClick={() => onOpenChange(!open)}
        aria-expanded={open}
        className="flex items-center gap-2 text-[13px] text-fg-soft transition-colors duration-hover ease-out hover:text-fg"
      >
        <ChevronRight
          className={cn(
            'size-3.5 transition-transform duration-chevron ease-out',
            open && 'rotate-90',
          )}
          strokeWidth={1.75}
        />
        More options
      </button>

      {open && (
        <div
          className="av-rise mt-5 grid gap-x-7 gap-y-5"
          /* two columns where there is room, one where there is not */
          style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(196px, 1fr))' }}
        >
          {/* speed limit */}
          <div>
            <FieldLabel>Speed limit</FieldLabel>
            <div className="mt-2 flex items-center gap-2.5">
              <Switch
                checked={values.limitOn}
                onCheckedChange={(v) => onChange({ limitOn: v })}
                aria-label="Limit speed"
              />
              <Input
                value={values.limitText}
                onChange={(e) => onChange({ limitText: e.target.value })}
                disabled={!values.limitOn}
                placeholder="4 MB"
                className={cn('h-8 w-[92px] text-[13px]', limitInvalid && 'border-fg-error')}
              />
              <span className="text-[12px] text-fg-faint">/s</span>
            </div>
          </div>

          {/* concurrent connections */}
          <div>
            <FieldLabel>Connections</FieldLabel>
            <div className="mt-2 flex items-center gap-1.5">
              {CONNECTIONS.map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => onChange({ connections: n })}
                  className={cn(
                    'numeric h-8 w-9 rounded-[5px] border text-[13px] transition-colors duration-hover ease-out',
                    values.connections === n
                      ? 'border-ln-500 bg-ink-750 text-fg'
                      : 'border-ln-700 text-fg-mute hover:border-ln-500 hover:text-fg-soft',
                  )}
                >
                  {n}
                </button>
              ))}
            </div>
          </div>

          {/* category */}
          <div>
            <FieldLabel>Category</FieldLabel>
            <div className="mt-2">
              <Segmented<Category>
                value={values.category}
                onChange={(v) => onChange({ category: v })}
                options={[
                  { value: 'general', label: 'General' },
                  { value: 'video', label: 'Video' },
                  { value: 'archive', label: 'Archive' },
                ]}
              />
            </div>
          </div>

          {/* queue priority */}
          <div>
            <FieldLabel>Priority</FieldLabel>
            <div className="mt-2">
              <Segmented<Priority>
                value={values.priority}
                onChange={(v) => onChange({ priority: v })}
                options={[
                  { value: 'high', label: 'High' },
                  { value: 'normal', label: 'Normal' },
                  { value: 'low', label: 'Low' },
                ]}
              />
            </div>
          </div>

          {/* scheduled start */}
          <div>
            <FieldLabel>Scheduled start</FieldLabel>
            <div className="mt-2 flex items-center gap-3">
              <Segmented<StartMode>
                value={values.startMode}
                onChange={(v) => onChange({ startMode: v })}
                options={[
                  { value: 'now', label: 'Now' },
                  { value: 'later', label: 'At' },
                  { value: 'paused', label: 'Manual' },
                ]}
              />
              {values.startMode === 'later' && (
                <Input
                  value={values.scheduleAt}
                  onChange={(e) => onChange({ scheduleAt: e.target.value })}
                  type="time"
                  className="av-fade-in h-8 w-[96px] px-2 font-mono text-[12px]"
                />
              )}
            </div>
          </div>

          {/* filename conflicts */}
          <div>
            <FieldLabel>If the file exists</FieldLabel>
            <div className="mt-2">
              <Segmented<ConflictPolicy>
                value={values.conflict}
                onChange={(v) => onChange({ conflict: v })}
                options={CONFLICTS}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

/** The engine's speed limit that the dialog's control is bounded by. */
export function describeLimit(values: AdvancedValues): string {
  if (!values.limitOn) return 'no speed limit'
  const v = parseSpeedLimit(values.limitText)
  return v ? `limited to ${formatSpeed(v)}` : 'invalid limit'
}
