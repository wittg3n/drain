import * as React from 'react'
import { cn } from '@/lib/utils'

/*
  Segmented — a hairline group of textual options. Deliberately not a
  tab component with a moving indicator; the selected option is marked
  by weight and a short underline, matching the status sentence.
*/
interface SegmentedProps<T extends string> {
  value: T
  options: { value: T; label: string }[]
  onChange: (value: T) => void
  className?: string
}

function Segmented<T extends string>({ value, options, onChange, className }: SegmentedProps<T>) {
  return (
    <div className={cn('flex items-center', className)} role="radiogroup">
      {options.map((opt, i) => {
        const selected = opt.value === value
        return (
          <React.Fragment key={opt.value}>
            {i > 0 && <span className="mx-2 h-px w-px bg-ln-900" aria-hidden />}
            <button
              type="button"
              role="radio"
              aria-checked={selected}
              onClick={() => onChange(opt.value)}
              className={cn(
                'relative h-6 text-[12px] transition-colors duration-hover ease-out',
                selected
                  ? 'font-medium text-fg'
                  : 'text-fg-mute hover:text-fg-soft',
              )}
            >
              {opt.label}
              <span
                className={cn(
                  'absolute inset-x-0 -bottom-0.5 h-px bg-fg transition-opacity duration-hover ease-out',
                  selected ? 'opacity-100' : 'opacity-0',
                )}
                aria-hidden
              />
            </button>
          </React.Fragment>
        )
      })}
    </div>
  )
}

export { Segmented }
