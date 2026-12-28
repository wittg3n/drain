import type { ReactNode } from 'react'

/*
  FieldLabel — the small technical caption above a form control.
  Mono, uppercase, tracked; a single luminance below the body text.
*/
export function FieldLabel({
  children,
  icon,
  className,
}: {
  children: ReactNode
  icon?: ReactNode
  className?: string
}) {
  return (
    <label
      className={
        'flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.1em] text-fg-mute' +
        (className ? ` ${className}` : '')
      }
    >
      {icon}
      {children}
    </label>
  )
}
