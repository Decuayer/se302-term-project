/**
 * @file ProductTour.tsx
 * @module renderer/components/Onboarding
 *
 * Responsibility: First-run skippable product onboarding: a welcome Modal followed by
 * a 7-step guided tour with spotlight highlight and viewport-clamped popovers over
 * real UI elements. Uses temporary Demo Mode (clearly labelled DEMO DATA) during the
 * tour and restores the exact previous state without touching real user data.
 */
import { useRouter } from 'next/router'
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { useDemo } from '../../demo/DemoProvider'
import { useLanguage } from '../LanguageProvider'
import { Badge, Button, Modal } from '../ui'

export const ONBOARDING_STORAGE_KEY = 'exam-scheduler.onboardingCompleted'

type TourStepId =
  'sidebar' | 'importCards' | 'generateSchedule' | 'studentView' | 'dailyView' | 'settings' | 'help'

interface TourStepConfig {
  id: TourStepId
  route: string
  selector: string
  preferredPlacement: 'right' | 'bottom' | 'top' | 'left'
}

export const TOUR_STEPS: readonly TourStepConfig[] = [
  {
    id: 'sidebar',
    route: '/dashboard',
    selector: '[data-tour="sidebar"]',
    preferredPlacement: 'right',
  },
  {
    id: 'importCards',
    route: '/import',
    selector: '[data-tour="import-cards"]',
    preferredPlacement: 'bottom',
  },
  {
    id: 'generateSchedule',
    route: '/import',
    selector: '[data-tour="generate-schedule"]',
    preferredPlacement: 'top',
  },
  {
    id: 'studentView',
    route: '/students',
    selector: '[data-tour="student-view"]',
    preferredPlacement: 'bottom',
  },
  {
    id: 'dailyView',
    route: '/daily',
    selector: '[data-tour="daily-view"]',
    preferredPlacement: 'bottom',
  },
  {
    id: 'settings',
    route: '/settings',
    selector: '[data-tour="settings-tabs"]',
    preferredPlacement: 'bottom',
  },
  {
    id: 'help',
    route: '/help',
    selector: '[data-tour="help-toc"]',
    preferredPlacement: 'right',
  },
]

interface OnboardingContextValue {
  active: boolean
  startTour: () => void
  openWelcome: () => void
}

const OnboardingContext = createContext<OnboardingContextValue | null>(null)

export function useOnboarding(): OnboardingContextValue {
  const ctx = useContext(OnboardingContext)
  if (!ctx) throw new Error('OnboardingProvider is required')
  return ctx
}

interface HighlightRect {
  top: number
  left: number
  width: number
  height: number
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value))
}

function computePopoverPosition(
  rect: HighlightRect | null,
  placement: TourStepConfig['preferredPlacement'],
  popoverWidth: number,
  popoverHeight: number,
): { top: number; left: number } {
  const margin = 16
  const gap = 14
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1280
  const vh = typeof window !== 'undefined' ? window.innerHeight : 800

  if (!rect) {
    return {
      top: clamp(Math.round((vh - popoverHeight) / 2), margin, vh - popoverHeight - margin),
      left: clamp(Math.round((vw - popoverWidth) / 2), margin, vw - popoverWidth - margin),
    }
  }

  let top: number
  let left: number

  if (placement === 'right') {
    left = rect.left + rect.width + gap
    top = rect.top + 24
    if (left + popoverWidth + margin > vw) {
      left = rect.left - popoverWidth - gap
    }
  } else if (placement === 'left') {
    left = rect.left - popoverWidth - gap
    top = rect.top + 24
  } else if (placement === 'top') {
    top = rect.top - popoverHeight - gap
    left = rect.left
    if (top < margin) {
      top = rect.top + rect.height + gap
    }
  } else {
    top = rect.top + rect.height + gap
    left = rect.left
    if (top + popoverHeight + margin > vh) {
      const above = rect.top - popoverHeight - gap
      top = above >= margin ? above : vh - popoverHeight - margin
    }
  }

  return {
    top: clamp(Math.round(top), margin, Math.max(margin, vh - popoverHeight - margin)),
    left: clamp(Math.round(left), margin, Math.max(margin, vw - popoverWidth - margin)),
  }
}

function readCompleted(): boolean {
  if (typeof window === 'undefined') return true
  try {
    return window.localStorage.getItem(ONBOARDING_STORAGE_KEY) === 'true'
  } catch {
    return true
  }
}

function writeCompleted(): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(ONBOARDING_STORAGE_KEY, 'true')
  } catch {
    // Ignore storage quota or restricted context errors.
  }
}

export function OnboardingProvider({ children }: { children: ReactNode }) {
  const router = useRouter()
  const { text, numbers } = useLanguage()
  const { enterTourDemo, exitTourDemo } = useDemo()
  const copy = text.onboarding

  const [phase, setPhase] = useState<'idle' | 'welcome' | 'tour'>('idle')
  const [stepIndex, setStepIndex] = useState(0)
  const [highlightRect, setHighlightRect] = useState<HighlightRect | null>(null)
  const [popoverCoords, setPopoverCoords] = useState<{ top: number; left: number }>({
    top: 96,
    left: 288,
  })
  const returnPathRef = useRef<string | null>(null)
  const popoverRef = useRef<HTMLDivElement>(null)
  const titleId = useId()
  const descId = useId()

  // Show welcome modal once on first run (deferred to an animation frame to stay hydration-safe).
  useEffect(() => {
    if (readCompleted()) return undefined
    const frame = requestAnimationFrame(() => setPhase('welcome'))
    return () => cancelAnimationFrame(frame)
  }, [])

  const finishOrSkip = useCallback(() => {
    writeCompleted()
    const shouldExitTour = phase === 'tour'
    setPhase('idle')
    setHighlightRect(null)
    if (shouldExitTour) {
      exitTourDemo()
      const target = returnPathRef.current
      returnPathRef.current = null
      if (target && router.pathname !== target) {
        void router.push(target)
      }
    }
  }, [exitTourDemo, phase, router])

  const startTour = useCallback(() => {
    if (returnPathRef.current === null) {
      returnPathRef.current = router.pathname || '/home'
    }
    void enterTourDemo('generated').then(() => {
      setStepIndex(0)
      setPhase('tour')
      const firstRoute = TOUR_STEPS[0].route
      if (router.pathname !== firstRoute) {
        void router.push(firstRoute)
      }
    })
  }, [enterTourDemo, router])

  const openWelcome = useCallback(() => {
    setPhase('welcome')
  }, [])

  const step = TOUR_STEPS[stepIndex]

  // Navigate to the current step's route when step changes during tour.
  useEffect(() => {
    if (phase !== 'tour' || !step) return
    if (router.pathname !== step.route) {
      void router.push(step.route)
    }
  }, [phase, router, step])

  // Track the target element's bounding rect and compute safe popover coordinates.
  useLayoutEffect(() => {
    if (phase !== 'tour' || !step) return undefined

    let frame = 0
    let attempts = 0
    let timer: ReturnType<typeof setTimeout> | undefined

    const measure = () => {
      const target = document.querySelector<HTMLElement>(step.selector)
      const pop = popoverRef.current
      const popW = pop?.offsetWidth || 368
      const popH = pop?.offsetHeight || 228

      if (!target) {
        setHighlightRect(null)
        setPopoverCoords(computePopoverPosition(null, step.preferredPlacement, popW, popH))
        if (attempts < 18) {
          attempts += 1
          timer = setTimeout(() => {
            frame = requestAnimationFrame(measure)
          }, 80)
        }
        return
      }

      const raw = target.getBoundingClientRect()
      const pad = 6
      const clampedTop = clamp(raw.top - pad, 4, window.innerHeight - 24)
      const clampedLeft = clamp(raw.left - pad, 4, window.innerWidth - 24)
      const maxH = Math.min(raw.height + pad * 2, window.innerHeight - clampedTop - 8)
      const maxW = Math.min(raw.width + pad * 2, window.innerWidth - clampedLeft - 8)
      const rect: HighlightRect = {
        top: clampedTop,
        left: clampedLeft,
        width: Math.max(24, maxW),
        height: Math.max(24, maxH),
      }
      setHighlightRect(rect)
      setPopoverCoords(computePopoverPosition(rect, step.preferredPlacement, popW, popH))
    }

    const scrollAndMeasure = () => {
      const target = document.querySelector<HTMLElement>(step.selector)
      if (target && step.id !== 'sidebar') {
        target.scrollIntoView({ block: 'nearest', behavior: 'auto' })
      }
      measure()
    }

    frame = requestAnimationFrame(scrollAndMeasure)

    const onReflow = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(measure)
    }

    window.addEventListener('resize', onReflow)
    window.addEventListener('scroll', onReflow, true)
    return () => {
      cancelAnimationFrame(frame)
      if (timer) clearTimeout(timer)
      window.removeEventListener('resize', onReflow)
      window.removeEventListener('scroll', onReflow, true)
    }
  }, [phase, router.pathname, step])

  // Keyboard handling (Escape skips) and focus management for the tour popover.
  useEffect(() => {
    if (phase !== 'tour') return undefined

    const focusFrame = requestAnimationFrame(() => {
      popoverRef.current?.focus({ preventScroll: true })
    })

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        finishOrSkip()
      }
    }

    document.addEventListener('keydown', onKeyDown)
    return () => {
      cancelAnimationFrame(focusFrame)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [finishOrSkip, phase, stepIndex])

  const stepCopy = step ? copy.steps[step.id] : null
  const isFirst = stepIndex === 0
  const isLast = stepIndex === TOUR_STEPS.length - 1

  return (
    <OnboardingContext.Provider value={{ active: phase !== 'idle', startTour, openWelcome }}>
      {children}

      <Modal
        open={phase === 'welcome'}
        title={copy.welcomeTitle}
        description={copy.welcomeDescription}
        onClose={finishOrSkip}
        closeLabel={text.common.close}
        size="md"
        testId="onboarding-welcome-modal"
        footer={
          <>
            <Button
              variant="secondary"
              size="md"
              data-testid="onboarding-skip"
              onClick={finishOrSkip}
            >
              {copy.skipTour}
            </Button>
            <Button variant="primary" size="md" data-testid="onboarding-start" onClick={startTour}>
              {copy.startTour}
            </Button>
          </>
        }
      >
        <p className="type-body text-[var(--color-ink-secondary)]">{copy.welcomeBody}</p>
      </Modal>

      {phase === 'tour' && stepCopy && (
        <div className="pointer-events-none fixed inset-0 z-50 print:hidden">
          {highlightRect ? (
            <div
              aria-hidden="true"
              data-testid="onboarding-spotlight"
              style={{
                top: highlightRect.top,
                left: highlightRect.left,
                width: highlightRect.width,
                height: highlightRect.height,
                boxShadow: '0 0 0 9999px rgba(15, 23, 42, 0.36)',
              }}
              className="pointer-events-none fixed rounded-[14px] ring-3 ring-[var(--color-accent-500)] transition-all duration-150"
            />
          ) : (
            <div aria-hidden="true" className="pointer-events-none fixed inset-0 bg-slate-950/35" />
          )}

          <div
            ref={popoverRef}
            role="dialog"
            aria-modal="false"
            aria-labelledby={titleId}
            aria-describedby={descId}
            tabIndex={-1}
            data-testid="onboarding-popover"
            data-tour-step={step.id}
            style={{ top: popoverCoords.top, left: popoverCoords.left }}
            className="pointer-events-auto fixed grid w-[min(368px,calc(100vw-32px))] gap-3.5 rounded-[var(--radius-card)] border border-[var(--color-border-subtle)] bg-[var(--color-surface-card)] p-4 shadow-[var(--shadow-elevated)] outline-none"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  data-testid="onboarding-step-indicator"
                  className="text-xs font-semibold text-[var(--color-primary-900)] tabular-nums"
                >
                  {copy.stepOf(numbers.format(stepIndex + 1), numbers.format(TOUR_STEPS.length))}
                </span>
                <Badge variant="warning" dot>
                  <span lang="en">DEMO DATA</span>
                </Badge>
              </div>
              <button
                type="button"
                aria-label={text.common.close}
                onClick={finishOrSkip}
                className="inline-flex h-7 w-7 items-center justify-center rounded-[var(--radius-control)] text-[var(--color-ink-muted)] transition-colors hover:bg-[var(--color-surface-muted)] hover:text-[var(--color-ink-primary)]"
              >
                <span aria-hidden="true">×</span>
              </button>
            </div>

            <div className="grid gap-1.5">
              <h2 id={titleId} className="type-card-title">
                {stepCopy.title}
              </h2>
              <p id={descId} className="type-small text-[var(--color-ink-secondary)]">
                {stepCopy.body}
              </p>
            </div>

            <div className="flex items-center justify-between gap-2 border-t border-[var(--color-border-subtle)] pt-3">
              <Button
                variant="ghost"
                size="sm"
                data-testid="onboarding-popover-skip"
                onClick={finishOrSkip}
              >
                {copy.skip}
              </Button>
              <div className="flex items-center gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  data-testid="onboarding-back"
                  disabled={isFirst}
                  onClick={() => setStepIndex((idx) => Math.max(0, idx - 1))}
                >
                  {copy.back}
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  data-testid="onboarding-next"
                  onClick={() => {
                    if (isLast) {
                      finishOrSkip()
                    } else {
                      setStepIndex((idx) => Math.min(TOUR_STEPS.length - 1, idx + 1))
                    }
                  }}
                >
                  {isLast ? copy.finish : copy.next}
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </OnboardingContext.Provider>
  )
}
