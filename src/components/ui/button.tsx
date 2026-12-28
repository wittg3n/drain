import * as React from 'react'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from '@/lib/utils'

/*
  Button — restyled away from any recognizable component-library defaults.
  The filled white variant is reserved for the few primary actions of the
  interface ("Add link", "Start download"). Everything else is quiet:
  hairline ghost buttons and bare icon buttons.
*/
const buttonVariants = cva(
  'inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-[5px] font-medium ' +
    'transition-colors duration-hover ease-out select-none ' +
    'disabled:pointer-events-none disabled:opacity-40 ' +
    '[&_svg]:pointer-events-none [&_svg]:shrink-0',
  {
    variants: {
      variant: {
        primary: 'bg-fg-action text-fg-onaction hover:bg-white active:bg-[#dedede]',
        outline:
          'border border-ln-700 text-fg hover:border-[#494949] hover:bg-ink-800 active:bg-ink-850',
        ghost: 'text-fg-soft hover:text-fg hover:bg-ink-800 active:bg-ink-850',
        quiet:
          'text-fg-mute hover:text-fg hover:bg-ink-800 active:bg-ink-850 border border-transparent',
        danger:
          'text-fg-error hover:bg-fg-errorfill active:bg-[#2a1d1d] border border-transparent hover:border-[#3a2a2a]',
      },
      size: {
        sm: 'h-7 px-2 text-[13px] [&_svg]:size-3.5',
        default: 'h-8 px-2.5 text-[14px] [&_svg]:size-4',
        lg: 'h-10 px-3.5 text-[14px] [&_svg]:size-4',
        icon: 'h-8 w-8 p-0 [&_svg]:size-[17px]',
        'icon-sm': 'h-7 w-7 p-0 [&_svg]:size-4',
      },
    },
    defaultVariants: {
      variant: 'ghost',
      size: 'default',
    },
  },
)

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, type = 'button', ...props }, ref) => (
    <button
      ref={ref}
      type={type}
      className={cn(buttonVariants({ variant, size }), className)}
      {...props}
    />
  ),
)
Button.displayName = 'Button'

export { Button, buttonVariants }
