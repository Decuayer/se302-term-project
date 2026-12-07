/**
 * @file relaxation.ts
 * @module core/engine
 *
 * Responsibility: Decides how to enlarge the exam period when no valid schedule
 * exists. Only the period may grow (slots per day first, then days); the hard rules
 * SR-01 and SR-02 are never relaxed.
 *
 * Owner: Alp Salın (CSP Engine) - D4-3
 * References: docs/md/description.md (relaxing constraints), SRS SR-08, Sec. 8
 */
import type { RelaxationStepDto } from '../../shared/ipcTypes'
import type { SchedulerConfig } from '../config/defaults'

/** One enlargement of the exam period. */
export type RelaxationStep = RelaxationStepDto

export interface PeriodSize {
  daysCount: number
  slotsPerDay: number
}

/**
 * Returns the next larger period to try, or null when the configured limits are reached.
 * @param current the period that just failed
 * @param config provides relaxation.maxSlotsPerDay and relaxation.maxDaysCount
 */
export function nextRelaxationStep(
  current: PeriodSize,
  config: SchedulerConfig,
): RelaxationStep | null {
  for (const kind of config.relaxation.order) {
    if (kind === 'addSlotPerDay' && current.slotsPerDay < config.relaxation.maxSlotsPerDay) {
      return { kind, daysCount: current.daysCount, slotsPerDay: current.slotsPerDay + 1 }
    }
    if (kind === 'addDay' && current.daysCount < config.relaxation.maxDaysCount) {
      return { kind, daysCount: current.daysCount + 1, slotsPerDay: current.slotsPerDay }
    }
  }
  return null
}
