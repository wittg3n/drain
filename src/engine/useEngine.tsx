import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useSyncExternalStore,
  type ReactNode,
} from 'react'
import type { DownloadEngine, EngineSnapshot } from './types'
import { useSettings } from '@/lib/motionPreference'
import { SimulatedDownloadEngine } from './engine'

/*
  The React binding for any DownloadEngine implementation. The tick loop
  lives here, at the edge: the engine itself stays passive so a real
  backend can push snapshots instead of being stepped.
*/

interface EngineContextValue {
  engine: DownloadEngine
}

const EngineContext = createContext<EngineContextValue | null>(null)

export function EngineProvider({
  children,
  engine,
}: {
  children: ReactNode
  engine?: DownloadEngine
}) {
  const engineRef = useRef<DownloadEngine | null>(null)
  if (!engineRef.current) {
    engineRef.current = engine ?? new SimulatedDownloadEngine()
  }

  const { settings } = useSettings()
  const { maxConcurrent, maxConnections, speedLimit, autoRetry, maxRetries, defaultDestination } = settings
  useEffect(() => {
    engineRef.current!.dispatch({
      type: 'updateSettings',
      patch: { maxConcurrent, maxConnections, speedLimit, autoRetry, maxRetries, defaultDestination },
    })
  }, [maxConcurrent, maxConnections, speedLimit, autoRetry, maxRetries, defaultDestination])

  const mounted = useRef(false)
  useEffect(() => {
    mounted.current = true
    const e = engineRef.current!
    const TICK_MS = 400
    let last = performance.now()
    let frame = 0
    const step = () => {
      const now = performance.now()
      const dt = now - last
      last = now
      e.dispatch({ type: 'tick', dtMs: dt })
      frame = window.setTimeout(step, TICK_MS)
    }
    frame = window.setTimeout(step, TICK_MS)
    return () => {
      window.clearTimeout(frame)
      // StrictMode immediately reattaches effects to the same engine.
      // Cancel the tick now, but only dispose on a lasting unmount.
      mounted.current = false
      queueMicrotask(() => {
        if (!mounted.current) e.dispose()
      })
    }
  }, [])

  const value = useMemo(() => ({ engine: engineRef.current! }), [])
  return <EngineContext.Provider value={value}>{children}</EngineContext.Provider>
}

export function useEngine(): DownloadEngine {
  const ctx = useContext(EngineContext)
  if (!ctx) throw new Error('EngineProvider is missing')
  return ctx.engine
}

/** Subscribe to engine snapshots. */
export function useEngineSnapshot(): EngineSnapshot {
  const engine = useEngine()
  const snapshot = useSyncExternalStore(
    engine.subscribe,
    engine.getSnapshot,
    engine.getSnapshot,
  )
  return snapshot
}
