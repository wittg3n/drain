import * as React from 'react'
import * as DialogPrimitive from '@radix-ui/react-dialog'
import { cn } from '@/lib/utils'

/*
  Dialog — an elevated graphite surface with a strong hairline.
  Restrained radii, one subtle drop for elevation, no glass, no glow.

  Centering and animation are deliberately separated:

    .dialog-layer   a fixed, full-viewport grid that centres whatever it
                    contains. It carries NO transform and NO animation, so
                    its geometry cannot be disturbed by anything.
    .dialog-panel   the visible surface. It carries the entrance animation,
                    whose transform is therefore free to run without
                    competing with the positioning.

  This split is the fix for a real defect. The panel used to be one element
  that both centred itself with `left-1/2 top-1/2 -translate-x-1/2
  -translate-y-1/2` and ran `av-rise`, whose keyframes animate `transform`
  with `fill-mode: both`. A CSS animation's transform replaces the property
  outright, and the `both` fill makes the final keyframe persist, so the
  element settled untranslated: its top-left corner came to rest at the
  centre of the client area, leaving the panel down and to the right with
  its right edge clipped.

  Anything that animates transform inside this dialog must therefore be a
  CHILD of the panel, never the panel itself.
*/

const Dialog = DialogPrimitive.Root
const DialogTrigger = DialogPrimitive.Trigger
const DialogClose = DialogPrimitive.Close

const DialogOverlay = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Overlay>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Overlay>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Overlay
    ref={ref}
    className={cn(
      'fixed inset-0 z-50 bg-[#050505]/[0.72]',
      // A single dim backdrop: it may fade, but it must never carry a
      // transform, and it must stop taking clicks the moment it closes.
      'data-[state=open]:animate-[av-fade-in_180ms_cubic-bezier(0.22,1,0.36,1)_both]',
      'data-[state=closed]:animate-[av-fade-out_140ms_cubic-bezier(0.22,1,0.36,1)_both]',
      'data-[state=closed]:pointer-events-none',
      className,
    )}
    {...props}
  />
))
DialogOverlay.displayName = 'DialogOverlay'

/**
 * The centering layer. Static by construction — it exists purely to place
 * the panel, so nothing here can fight the panel's own animation. The
 * padding keeps the panel clear of the window edge at small sizes.
 */
function DialogLayer({ children }: { children: React.ReactNode }) {
  return (
    <div
      className="dialog-layer"
      style={{ ['--app-titlebar-inset' as string]: 'var(--titlebar-h, 0px)' }}
    >
      {children}
    </div>
  )
}

const DialogContent = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Content> & {
    size?: 'sm' | 'md' | 'lg' | 'xl'
  }
>(({ className, children, size = 'md', ...props }, ref) => (
  <DialogPrimitive.Portal>
    <DialogOverlay />
    <DialogLayer>
      <DialogPrimitive.Content
        ref={ref}
        className={cn(
          'dialog-panel',
          'z-50 flex flex-col rounded-[12px] border border-ln-500 bg-ink-900 shadow-[0_18px_44px_-18px_rgba(0,0,0,0.8)]',
          // the panel animates opacity and scale only — never position
          'data-[state=open]:animate-[dialog-in_180ms_cubic-bezier(0.22,1,0.36,1)_both]',
          'data-[state=closed]:animate-[dialog-out_140ms_cubic-bezier(0.22,1,0.36,1)_both]',
          size === 'sm' && 'max-w-[380px]',
          size === 'md' && 'max-w-[460px]',
          size === 'lg' && 'max-w-[540px]',
          size === 'xl' && 'max-w-[572px]',
          className,
        )}
        {...props}
      >
        {children}
      </DialogPrimitive.Content>
    </DialogLayer>
  </DialogPrimitive.Portal>
))
DialogContent.displayName = 'DialogContent'

function DialogHeader({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn('flex shrink-0 items-center gap-3 px-7 pb-5 pt-6', className)}
      {...props}
    />
  )
}

function DialogTitle({ className, ...props }: React.ComponentPropsWithoutRef<typeof DialogPrimitive.Title>) {
  return (
    <DialogPrimitive.Title
      className={cn('text-[22px] font-semibold tracking-[-0.018em] text-fg', className)}
      {...props}
    />
  )
}

function DialogDescription({
  className,
  ...props
}: React.ComponentPropsWithoutRef<typeof DialogPrimitive.Description>) {
  return (
    <DialogPrimitive.Description
      className={cn('mt-1 text-[14px] leading-relaxed text-fg-soft', className)}
      {...props}
    />
  )
}

/** The scrolling middle region. It owns overflow so the panel cannot grow. */
function DialogBody({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('dialog-body px-7 pb-6', className)} {...props} />
}

function DialogFooter({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        // Actions wrap rather than clip when the window is narrow.
        'flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-ln-900 px-7 py-4',
        className,
      )}
      {...props}
    />
  )
}

/** The hairline that closes a dialog's header. */
function DialogSeparator() {
  return <span aria-hidden className="block h-px w-full shrink-0 bg-ln-900" />
}

export {
  Dialog,
  DialogTrigger,
  DialogClose,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogBody,
  DialogFooter,
  DialogSeparator,
}
