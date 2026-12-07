import { createContext, useContext, useState, type ReactNode } from 'react'

const SetupContext = createContext<{
  step: number | null
  setStep: (step: number | null) => void
} | null>(null)

export function SetupSession({ children }: { children: ReactNode }) {
  const [step, setStep] = useState<number | null>(null)

  return <SetupContext.Provider value={{ step, setStep }}>{children}</SetupContext.Provider>
}

export function useSetupSession() {
  const session = useContext(SetupContext)
  if (!session) throw new Error('SetupSession is required')
  return session
}
