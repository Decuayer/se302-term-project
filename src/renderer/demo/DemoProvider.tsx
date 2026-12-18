import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { useAppStore } from '../store/useAppStore'
import {
  createDemoState,
  updateDemoState,
  type DemoAction,
  type DemoFixtures,
  type DemoScenario,
  type DemoState,
} from './model'

const available = process.env.NODE_ENV === 'development'

type DemoSession =
  | { phase: 'real' | 'loading' | 'error' }
  | { phase: 'demo'; fixtures: DemoFixtures; state: DemoState; fromTour?: boolean }

interface DemoContextValue {
  available: boolean
  demo: DemoState | null
  loading: boolean
  /** True while a real scheduling run is active; Demo Mode would hide its progress and outcome. */
  entryBlocked: boolean
  loadFailed: boolean
  enterDemo: () => void
  exitDemo: () => void
  /**
   * Enters a temporary Demo Mode preview specifically for the guided onboarding tour
   * (available in both development and production builds, clearly labelled DEMO DATA).
   * Restores the exact previous session when `exitTourDemo` is called without touching real data.
   */
  enterTourDemo: (scenario?: DemoScenario) => Promise<void>
  exitTourDemo: () => void
  dispatch: (action: DemoAction) => void
}

const DemoContext = createContext<DemoContextValue | null>(null)

export function DemoProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<DemoSession>({ phase: 'real' })
  const sessionRef = useRef<DemoSession>(session)
  useEffect(() => {
    sessionRef.current = session
  }, [session])
  const priorSessionRef = useRef<DemoSession | null>(null)
  const realRunActive = useAppStore((state) => state.running)

  const enterDemo = useCallback(() => {
    const current = sessionRef.current
    if (
      process.env.NODE_ENV !== 'development' ||
      useAppStore.getState().running ||
      current.phase === 'loading' ||
      current.phase === 'demo'
    )
      return

    setSession({ phase: 'loading' })
    // Load the fixture only in a development build and only after explicit opt-in.
    void import('./fixtures.json')
      .then(({ default: fixtures }) => {
        setSession((prev) =>
          prev.phase === 'loading'
            ? { phase: 'demo', fixtures, state: createDemoState(fixtures) }
            : prev,
        )
      })
      .catch(() => {
        setSession((prev) => (prev.phase === 'loading' ? { phase: 'error' } : prev))
      })
  }, [])

  const exitDemo = useCallback(() => {
    priorSessionRef.current = null
    setSession({ phase: 'real' })
  }, [])

  const enterTourDemo = useCallback(async (scenario: DemoScenario = 'generated') => {
    if (useAppStore.getState().running) return
    const current = sessionRef.current
    if (priorSessionRef.current === null) {
      priorSessionRef.current = current
    }
    if (current.phase === 'demo') {
      setSession({
        ...current,
        state: updateDemoState(current.state, { type: 'load', scenario }, current.fixtures),
        fromTour: current.fromTour ?? false,
      })
      return
    }
    setSession({ phase: 'loading' })
    try {
      const { default: fixtures } = await import('./fixtures.json')
      const base = createDemoState(fixtures)
      const populated = updateDemoState(base, { type: 'load', scenario }, fixtures)
      setSession({ phase: 'demo', fixtures, state: populated, fromTour: true })
    } catch {
      setSession({ phase: 'error' })
    }
  }, [])

  const exitTourDemo = useCallback(() => {
    const previous = priorSessionRef.current
    priorSessionRef.current = null
    if (previous && previous.phase === 'demo') {
      setSession(previous)
    } else {
      setSession({ phase: 'real' })
    }
  }, [])

  const dispatch = useCallback((action: DemoAction) => {
    setSession((current) =>
      current.phase === 'demo'
        ? { ...current, state: updateDemoState(current.state, action, current.fixtures) }
        : current,
    )
  }, [])

  return (
    <DemoContext.Provider
      value={{
        available,
        demo: session.phase === 'demo' ? session.state : null,
        loading: session.phase === 'loading',
        entryBlocked: realRunActive,
        loadFailed: session.phase === 'error',
        enterDemo,
        exitDemo,
        enterTourDemo,
        exitTourDemo,
        dispatch,
      }}
    >
      {children}
    </DemoContext.Provider>
  )
}

export function useDemo() {
  const context = useContext(DemoContext)
  if (!context) throw new Error('DemoProvider is required')
  return context
}

export function useDisplayedSchedule() {
  const { demo } = useDemo()
  const realSchedule = useAppStore((state) => state.schedule)
  return demo === null ? realSchedule : demo.schedule
}
