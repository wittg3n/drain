import type { ReactNode } from 'react'

/*
  Window chrome — a desktop frame for the prototype. In a packaged
  Tauri build this component is replaced by the real native window;
  here it draws the window on a slightly deeper desk surface and
  renders discreet monochrome window controls. The strip carries
  `data-tauri-drag-region` so it behaves identically in Tauri.

  The frame is resizable by hand (down to 720 × 500) to exercise the
  fixed-header, scrolling-list layout at small sizes.
*/

const isTauri =
  typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window

export function WindowChrome({ children }: { children: ReactNode }) {
  if (isTauri) {
    // Native window: no frame at all. `av-app-root` keeps the column
    // container queries working at any native window width.
    return (
      <div className="av-app-root flex h-screen w-screen flex-col overflow-hidden bg-ink-950">
        {children}
      </div>
    )
  }
  return (
    <div
      className="flex h-screen w-screen items-center justify-center overflow-hidden bg-[#060606]"
      style={{ padding: 24 }}
    >
      <div
        className="av-window flex flex-col overflow-hidden rounded-[8px] border border-[#1e1e1e] bg-ink-950 shadow-[0_30px_80px_-30px_rgba(0,0,0,0.9)]"
        style={{
          width: 'min(960px, 100%)',
          height: 'min(640px, 100%)',
          minWidth: 720,
          minHeight: 500,
          resize: 'both',
        }}
      >
        {children}
      </div>
    </div>
  )
}

export function TitleBar() {
  if (isTauri) return null
  return (
    <div
      data-tauri-drag-region
      className="flex h-[34px] shrink-0 items-center justify-end border-b border-ln-900 pl-3.5 select-none"
    >
      <div data-tauri-drag-region className="flex-1" />
      <div className="flex h-full items-stretch">
        <ControlButton label="Minimize">
          <svg viewBox="0 0 10 10" className="h-[9px] w-[9px] text-fg-mute">
            <line x1="0.5" y1="5" x2="9.5" y2="5" stroke="currentColor" strokeWidth="1" />
          </svg>
        </ControlButton>
        <ControlButton label="Maximize">
          <svg viewBox="0 0 10 10" className="h-[9px] w-[9px] text-fg-mute">
            <rect x="0.5" y="0.5" width="9" height="9" fill="none" stroke="currentColor" strokeWidth="1" />
          </svg>
        </ControlButton>
        <ControlButton label="Close">
          <svg viewBox="0 0 10 10" className="h-[9px] w-[9px] text-fg-mute">
            <path d="M1 1l8 8M9 1L1 9" stroke="currentColor" strokeWidth="1" />
          </svg>
        </ControlButton>
      </div>
    </div>
  )
}

function ControlButton({ children, label }: { children: ReactNode; label: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      className="flex w-[46px] items-center justify-center text-fg-mute transition-colors duration-hover ease-out hover:bg-ink-800 hover:text-fg-soft active:bg-ink-850"
      data-tauri-drag-region={false}
    >
      {children}
    </button>
  )
}
