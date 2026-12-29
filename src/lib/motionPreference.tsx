import { invoke, isTauri } from '@tauri-apps/api/core'
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import {
  DEFAULTS,
  load,
  save,
  type MotionPreference,
  type PersistedSettings,
  type SaveResult,
  type SettingsTab,
} from './settingsStore'

/*
  MotionPreference — the single owner of every animated property.

  One value decides both what the CSS does and what the motion library
  does, so the two can never disagree:

    data-motion="full"     set on <html>; the CSS reads it, and the
                           library receives `reducedMotion: false`
    data-motion="reduced"  set on <html>; the CSS drops travel, and the
                           library receives `reducedMotion: true`

  `system` is not a third styling mode: it resolves to full or reduced by
  following the OS preference live, so a change made in Windows Settings
  takes effect without restarting the app.

  This module also owns the persisted settings object, because the motion
  preference is one of its fields and splitting them would give two owners
  to the same value.
*/

interface SettingsContextValue {
  settings: PersistedSettings
  /** The resolved mode after `system` has been evaluated. */
  resolvedMotion: 'full' | 'reduced'
  /** True when the OS is asking for less motion. */
  systemPrefersReduced: boolean
  /** Patch settings; the change is applied and persisted immediately. */
  update: (patch: Partial<PersistedSettings>) => SaveResult
  setMotion: (mode: MotionPreference) => SaveResult
  setTab: (tab: SettingsTab) => void
  /** Set when the last save did not reach storage. */
  saveError: string | null
  dismissSaveError: () => void
  /** Set when stored settings could not be read or had to be migrated. */
  loadError: string | null
}

const SettingsContext = createContext<SettingsContextValue | null>(null)

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [initial] = useState(() => load())
  const [settings, setSettings] = useState<PersistedSettings>(initial.settings)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [systemPrefersReduced, setSystemPrefersReduced] = useState(() => systemQuery())

  useEffect(() => {
    if (!isTauri()) return
    let active = true
    invoke<string>('downloads_directory').then(path => {
      if (active) setSettings(prev => prev.defaultDestination === DEFAULTS.defaultDestination
        ? { ...prev, defaultDestination: path } : prev)
    }).catch(() => { /* The destination remains editable. */ })
    return () => { active = false }
  }, [])

  // Follow the OS preference for as long as the app is open, so `system`
  // is genuinely live rather than sampled once at startup.
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    const onChange = () => setSystemPrefersReduced(mq.matches)
    onChange()
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])

  const resolvedMotion: 'full' | 'reduced' =
    settings.motion === 'system'
      ? systemPrefersReduced
        ? 'reduced'
        : 'full'
      : settings.motion

  /*
    The one place the document's motion mode is written. Everything else —
    every CSS transition, every Motion component — reads this attribute or
    the value above, so there is a single owner for the animated property
    and no way for the two systems to drift apart.
  */
  useEffect(() => {
    const root = document.documentElement
    root.setAttribute('data-motion', resolvedMotion)
    root.style.colorScheme = 'dark'
  }, [resolvedMotion])

  const persist = useCallback((next: PersistedSettings): SaveResult => {
    const result = save(next)
    setSaveError(result.ok ? null : result.error)
    return result
  }, [])

  const update = useCallback(
    (patch: Partial<PersistedSettings>): SaveResult => {
      let result: SaveResult = { ok: true, error: null }
      setSettings((prev) => {
        const next = { ...prev, ...patch, version: DEFAULTS.version }
        result = persist(next)
        return next
      })
      return result
    },
    [persist],
  )

  const setMotion = useCallback(
    (mode: MotionPreference) => update({ motion: mode }),
    [update],
  )

  const setTab = useCallback((tab: SettingsTab) => update({ settingsTab: tab }), [update])

  const value = useMemo<SettingsContextValue>(
    () => ({
      settings,
      resolvedMotion,
      systemPrefersReduced,
      update,
      setMotion,
      setTab,
      saveError,
      dismissSaveError: () => setSaveError(null),
      loadError: initial.error,
    }),
    [settings, resolvedMotion, systemPrefersReduced, update, setMotion, setTab, saveError, initial.error],
  )

  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>
}

export function useSettings(): SettingsContextValue {
  const ctx = useContext(SettingsContext)
  if (!ctx) throw new Error('SettingsProvider is missing')
  return ctx
}

/**
 * The motion preference in the shape the motion library expects. Components
 * pass this to their transition decisions instead of calling the library's
 * own `useReducedMotion`, which reads the OS directly and would therefore
 * ignore the in-app choice.
 */
export function useMotionMode(): {
  reduced: boolean
  /** A duration in ms, or 0 when motion should not travel. */
  ms: (full: number) => number
} {
  const { resolvedMotion } = useSettings()
  const reduced = resolvedMotion === 'reduced'
  return useMemo(
    () => ({
      reduced,
      ms: (full: number) => (reduced ? 0 : full),
    }),
    [reduced],
  )
}

function systemQuery(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}
