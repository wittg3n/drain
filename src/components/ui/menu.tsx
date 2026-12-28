import * as React from 'react'
import * as DropdownMenuPrimitive from '@radix-ui/react-dropdown-menu'
import { cn } from '@/lib/utils'

/*
  Menu — a quiet graphite sheet with hairline border. Items are text-only
  rows; the destructive variant is the one place the desaturated red appears
  alongside a hairline separation, never a colored fill.
*/
const Menu = DropdownMenuPrimitive.Root
const MenuTrigger = DropdownMenuPrimitive.Trigger
const MenuSub = DropdownMenuPrimitive.Sub
const MenuRadioGroup = DropdownMenuPrimitive.RadioGroup
const MenuSubTrigger = DropdownMenuPrimitive.SubTrigger

const MenuContent = React.forwardRef<
  React.ElementRef<typeof DropdownMenuPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof DropdownMenuPrimitive.Content>
>(({ className, sideOffset = 6, ...props }, ref) => (
  <DropdownMenuPrimitive.Portal>
    <DropdownMenuPrimitive.Content
      ref={ref}
      sideOffset={sideOffset}
      className={cn(
        'z-50 min-w-[184px] rounded-[6px] border border-ln-700 bg-ink-850 p-1 shadow-[0_12px_32px_-12px_rgba(0,0,0,0.8)]',
        'data-[state=open]:animate-[av-fade-in_140ms_cubic-bezier(0.22,1,0.36,1)_both] data-[state=closed]:animate-[av-fade-in_110ms_cubic-bezier(0.22,1,0.36,1)_reverse]',
        className,
      )}
      {...props}
    />
  </DropdownMenuPrimitive.Portal>
))
MenuContent.displayName = 'MenuContent'

const MenuItem = React.forwardRef<
  React.ElementRef<typeof DropdownMenuPrimitive.Item>,
  React.ComponentPropsWithoutRef<typeof DropdownMenuPrimitive.Item> & {
    variant?: 'default' | 'danger'
    hint?: string
  }
>(({ className, variant = 'default', hint, children, ...props }, ref) => (
  <DropdownMenuPrimitive.Item
    ref={ref}
    className={cn(
      'flex h-7 cursor-default select-none items-center gap-2.5 rounded-[4px] px-2 text-[12px] outline-none transition-colors duration-hover ease-out',
      variant === 'default' &&
        'text-fg-soft data-[highlighted]:bg-ink-800 data-[highlighted]:text-fg',
      variant === 'danger' &&
        'text-fg-error data-[highlighted]:bg-fg-errorfill data-[highlighted]:text-[#f2a9a3]',
      'data-[disabled]:opacity-40',
      className,
    )}
    {...props}
  >
    {children}
    {hint ? (
      <span className="ml-auto pl-6 font-mono text-[10px] tracking-[0.04em] text-fg-faint">
        {hint}
      </span>
    ) : null}
  </DropdownMenuPrimitive.Item>
))
MenuItem.displayName = 'MenuItem'

const MenuCheckboxItem = React.forwardRef<
  React.ElementRef<typeof DropdownMenuPrimitive.CheckboxItem>,
  React.ComponentPropsWithoutRef<typeof DropdownMenuPrimitive.CheckboxItem>
>(({ className, children, ...props }, ref) => (
  <DropdownMenuPrimitive.CheckboxItem
    ref={ref}
    className={cn(
      'relative flex h-7 cursor-default select-none items-center gap-2.5 rounded-[4px] py-0 pl-7 pr-2 text-[12px] text-fg-soft outline-none transition-colors duration-hover ease-out data-[highlighted]:bg-ink-800 data-[highlighted]:text-fg',
      className,
    )}
    {...props}
  >
    <span className="absolute left-2 flex size-3.5 items-center justify-center">
      <DropdownMenuPrimitive.ItemIndicator>
        <svg viewBox="0 0 10 10" className="size-2.5 fill-fg">
          <path d="M3.6 7.6 1 5l.9-.9L3.6 5.8 8.1 1.3l.9.9z" />
        </svg>
      </DropdownMenuPrimitive.ItemIndicator>
    </span>
    {children}
  </DropdownMenuPrimitive.CheckboxItem>
))
MenuCheckboxItem.displayName = 'MenuCheckboxItem'

const MenuRadioItem = React.forwardRef<
  React.ElementRef<typeof DropdownMenuPrimitive.RadioItem>,
  React.ComponentPropsWithoutRef<typeof DropdownMenuPrimitive.RadioItem>
>(({ className, children, ...props }, ref) => (
  <DropdownMenuPrimitive.RadioItem
    ref={ref}
    className={cn(
      'relative flex h-7 cursor-default select-none items-center gap-2.5 rounded-[4px] py-0 pl-7 pr-2 text-[12px] text-fg-soft outline-none transition-colors duration-hover ease-out data-[highlighted]:bg-ink-800 data-[highlighted]:text-fg',
      className,
    )}
    {...props}
  >
    <span className="absolute left-2 flex size-3.5 items-center justify-center">
      <DropdownMenuPrimitive.ItemIndicator>
        <span className="block size-1.5 rounded-full bg-fg" />
      </DropdownMenuPrimitive.ItemIndicator>
    </span>
    {children}
  </DropdownMenuPrimitive.RadioItem>
))
MenuRadioItem.displayName = 'MenuRadioItem'

const MenuSubContent = React.forwardRef<
  React.ElementRef<typeof DropdownMenuPrimitive.SubContent>,
  React.ComponentPropsWithoutRef<typeof DropdownMenuPrimitive.SubContent>
>(({ className, ...props }, ref) => (
  <DropdownMenuPrimitive.SubContent
    ref={ref}
    className={cn(
      'z-50 min-w-[168px] rounded-[6px] border border-ln-700 bg-ink-850 p-1 shadow-[0_12px_32px_-12px_rgba(0,0,0,0.8)]',
      'data-[state=open]:animate-[av-fade-in_140ms_cubic-bezier(0.22,1,0.36,1)_both]',
      className,
    )}
    {...props}
  />
))
MenuSubContent.displayName = 'MenuSubContent'

const MenuLabel = React.forwardRef<
  React.ElementRef<typeof DropdownMenuPrimitive.Label>,
  React.ComponentPropsWithoutRef<typeof DropdownMenuPrimitive.Label>
>(({ className, ...props }, ref) => (
  <DropdownMenuPrimitive.Label
    ref={ref}
    className={cn('px-2 pb-1 pt-1.5 font-mono text-[10px] uppercase tracking-[0.14em] text-fg-faint', className)}
    {...props}
  />
))
MenuLabel.displayName = 'MenuLabel'

const MenuSeparator = React.forwardRef<
  React.ElementRef<typeof DropdownMenuPrimitive.Separator>,
  React.ComponentPropsWithoutRef<typeof DropdownMenuPrimitive.Separator>
>(({ className, ...props }, ref) => (
  <DropdownMenuPrimitive.Separator
    ref={ref}
    className={cn('my-1 h-px bg-ln-900', className)}
    {...props}
  />
))
MenuSeparator.displayName = 'MenuSeparator'

export {
  Menu,
  MenuTrigger,
  MenuContent,
  MenuItem,
  MenuCheckboxItem,
  MenuRadioItem,
  MenuLabel,
  MenuSeparator,
  MenuSub,
  MenuSubTrigger,
  MenuSubContent,
  MenuRadioGroup,
}
