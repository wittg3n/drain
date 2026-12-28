import * as React from 'react'
import * as SwitchPrimitive from '@radix-ui/react-switch'
import { cn } from '@/lib/utils'

/*
  Switch — a rectangular hairline track, an offset square knob.
  Active state is luminance, not color; the knob travels, the track
  simply lightens. Nothing pulses.
*/
const Switch = React.forwardRef<
  React.ElementRef<typeof SwitchPrimitive.Root>,
  React.ComponentPropsWithoutRef<typeof SwitchPrimitive.Root>
>(({ className, ...props }, ref) => (
  <SwitchPrimitive.Root
    ref={ref}
    className={cn(
      'peer inline-flex h-[18px] w-[32px] shrink-0 cursor-pointer items-center rounded-[4px] border transition-colors duration-hover ease-out',
      'border-ln-700 bg-ink-800 hover:border-[#494949]',
      'data-[state=checked]:border-[#494949] data-[state=checked]:bg-[#3a3a3a]',
      'focus-visible:outline-none data-[disabled]:opacity-40 data-[disabled]:cursor-not-allowed',
      className,
    )}
    {...props}
  >
    <SwitchPrimitive.Thumb
      className={cn(
        'pointer-events-none block h-3 w-3 rounded-[2px] bg-fg-mute transition-transform duration-hover ease-out',
        'data-[state=checked]:translate-x-[15px] data-[state=checked]:bg-fg',
      )}
    />
  </SwitchPrimitive.Root>
))
Switch.displayName = 'Switch'

export { Switch }
