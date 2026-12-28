import * as React from 'react'
import * as SliderPrimitive from '@radix-ui/react-slider'
import { cn } from '@/lib/utils'

/*
  Slider — a 1px rail with a small square thumb. The thumb is a hairline
  rectangle, not a circle, to keep the interface in the same geometric
  family as the dividers and progress markers.
*/
const Slider = React.forwardRef<
  React.ElementRef<typeof SliderPrimitive.Root>,
  React.ComponentPropsWithoutRef<typeof SliderPrimitive.Root>
>(({ className, ...props }, ref) => (
  <SliderPrimitive.Root
    ref={ref}
    className={cn(
      'relative flex h-5 w-full touch-none select-none items-center',
      className,
    )}
    {...props}
  >
    <SliderPrimitive.Track className="relative h-px w-full grow bg-ln-900">
      <SliderPrimitive.Range className="absolute h-px bg-fg-soft" />
    </SliderPrimitive.Track>
    <SliderPrimitive.Thumb
      className={cn(
        'block h-3.5 w-2 rounded-[2px] border border-ln-700 bg-ink-850 transition-colors duration-hover ease-out',
        'hover:border-[#b3b3b3] focus-visible:outline-none focus-visible:border-fg-soft',
        'data-[disabled]:opacity-40',
      )}
      aria-label="value"
    />
  </SliderPrimitive.Root>
))
Slider.displayName = 'Slider'

export { Slider }
