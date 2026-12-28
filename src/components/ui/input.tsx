import * as React from 'react'
import { cn } from '@/lib/utils'

/*
  Input — a single hairline underline field or a flat hairline box.
  No rounded pills, no inset shadows; focus is a change of line luminance.
*/
export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  variant?: 'box' | 'line'
}

const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, variant = 'box', ...props }, ref) => (
    <input
      ref={ref}
      spellCheck={false}
      autoComplete="off"
      className={cn(
        'h-8 w-full bg-transparent text-[13px] text-fg placeholder:text-fg-faint transition-colors duration-hover ease-out',
        variant === 'box' &&
          'rounded-[5px] border border-ln-700 px-2.5 hover:border-[#494949] focus:border-[#b3b3b3] focus:outline-none',
        variant === 'line' &&
          'border-0 border-b border-ln-700 pb-1.5 focus:border-fg-soft focus:outline-none',
        className,
      )}
      {...props}
    />
  ),
)
Input.displayName = 'Input'

const Textarea = React.forwardRef<
  HTMLTextAreaElement,
  React.TextareaHTMLAttributes<HTMLTextAreaElement>
>(({ className, ...props }, ref) => (
  <textarea
    ref={ref}
    spellCheck={false}
    className={cn(
      'w-full resize-none rounded-[5px] border border-ln-700 bg-transparent px-2.5 py-2 text-[13px] text-fg placeholder:text-fg-faint hover:border-[#494949] focus:border-[#b3b3b3] focus:outline-none transition-colors duration-hover ease-out',
      className,
    )}
    {...props}
  />
))
Textarea.displayName = 'Textarea'

export { Input, Textarea }
