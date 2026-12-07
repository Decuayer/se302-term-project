import { createContext, useContext, useState, type ReactNode } from 'react'
import { useAppStore } from '../store/useAppStore'
import {
  createDemoState,
  updateDemoState,
  type DemoAction,
  type DemoFixtures,
  type DemoState,
} from './model'

const available = process.env.NODE_ENV === 'development'

type DemoSession =
  | { phase: 'real' | 'loading' | 'error' }
  | { phase: 'demo'; fixtures: DemoFixtures; state: DemoState }

interface DemoContextValue {
  available: boolean
  demo: DemoState | null
  loading: boolean
  /** True while a real scheduling run is active; Demo Mode would hide its progress and outcome. */
  entryBlocked: boolean
  loadFailed: boolean
  enterDemo: () => void
  exitDemo: () => void
  dispatch: (action: DemoAction) => void
}

const DemoContext = createContext<DemoContextValue | null>(null)

export function DemoProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<DemoSession>({ phase: 'real' })
  const realRunActive = useAppStore((state) => state.running)

  function enterDemo() {
    if (
      process.env.NODE_ENV !== 'development' ||
      useAppStore.getState().running ||
      session.phase === 'loading' ||
      session.phase === 'demo'
    )
      return

    setSession({ phase: 'loading' })
    // Load the fixture only in a development build and only after explicit opt-in.
    void import('./fixtures.json')
      .then(({ default: fixtures }) => {
        setSession((current) =>
          current.phase === 'loading'
            ? { phase: 'demo', fixtures, state: createDemoState(fixtures) }
            : current,
        )
      })
      .catch(() => {
        setSession((current) => (current.phase === 'loading' ? { phase: 'error' } : current))
      })
  }

  function exitDemo() {
    setSession({ phase: 'real' })
  }

  function dispatch(action: DemoAction) {
    setSession((current) =>
      current.phase === 'demo'
        ? { ...current, state: updateDemoState(current.state, action, current.fixtures) }
        : current,
    )
  }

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
