import * as React from 'react'
import * as TooltipPrimitive from '@radix-ui/react-tooltip'
import { cn } from '@/lib/utils'

/*
  Tooltip — used sparingly: keyboard shortcut hints and the
  per-portion historical values of the transfer visualization.
  A flat graphite chip, hairline border, no arrow fill.
*/
const TooltipProvider = TooltipPrimitive.Provider
const Tooltip = TooltipPrimitive.Root
const TooltipTrigger = TooltipPrimitive.Trigger
const TooltipPortal = TooltipPrimitive.Portal

const TooltipContent = React.forwardRef<
  React.ElementRef<typeof TooltipPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof TooltipPrimitive.Content>
>(({ className, sideOffset = 6, ...props }, ref) => (
  <TooltipPrimitive.Portal>
    <TooltipPrimitive.Content
      ref={ref}
      sideOffset={sideOffset}
      className={cn(
        'z-50 rounded-[5px] border border-ln-700 bg-ink-850 px-2 py-1.5 text-[11px] leading-none text-fg-soft shadow-[0_8px_24px_-10px_rgba(0,0,0,0.8)]',
        'data-[state=delayed-open]:animate-[av-fade-in_140ms_cubic-bezier(0.22,1,0.36,1)_both]',
        className,
      )}
      {...props}
    />
  </TooltipPrimitive.Portal>
))
TooltipContent.displayName = 'TooltipContent'

export { Tooltip, TooltipTrigger, TooltipContent, TooltipProvider, TooltipPortal }
