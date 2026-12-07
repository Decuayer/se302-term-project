/**
 * Pins the T-0 scheduling decisions (docs/md/decisions.md, 07.12.2026) so that a change to a
 * default is always a deliberate, reviewed change.
 */
import { describe, expect, it } from 'vitest'
import { DEFAULT_SCHEDULER_CONFIG, getSlotLabel } from '../../../src/core/config/defaults'
import { MAX_DAYS_COUNT, MAX_SLOTS_PER_DAY } from '../../../src/main/ipc/validators'
import { SCHEDULER_TIMEOUT_MS } from '../../../src/main/config'

describe('T-0 default scheduler configuration', () => {
  it('uses 5 days with 4 slots per day (D-01)', () => {
    expect(DEFAULT_SCHEDULER_CONFIG.daysCount).toBe(5)
    expect(DEFAULT_SCHEDULER_CONFIG.slotsPerDay).toBe(4)
  })

  it('labels the four default slots with their time ranges (D-02)', () => {
    expect(DEFAULT_SCHEDULER_CONFIG.slotLabels).toEqual([
      '09:00–11:00',
      '11:30–13:30',
      '14:00–16:00',
      '16:30–18:30',
    ])
    expect(DEFAULT_SCHEDULER_CONFIG.slotLabels).toHaveLength(DEFAULT_SCHEDULER_CONFIG.slotsPerDay)
  })

  it('never relaxes SR-01 and SR-02 and measures the gap in slot indexes', () => {
    expect(DEFAULT_SCHEDULER_CONFIG.maxExamsPerStudentPerDay).toBe(2)
    expect(DEFAULT_SCHEDULER_CONFIG.minSlotGapPerStudent).toBe(2)
  })

  it('grows slots per day up to 6 first, then days up to 10 (D-03)', () => {
    expect(DEFAULT_SCHEDULER_CONFIG.relaxation).toEqual({
      maxSlotsPerDay: 6,
      maxDaysCount: 10,
      order: ['addSlotPerDay', 'addDay'],
    })
  })

  it('accepts exactly the relaxation limits as the largest period over IPC', () => {
    expect(MAX_SLOTS_PER_DAY).toBe(DEFAULT_SCHEDULER_CONFIG.relaxation.maxSlotsPerDay)
    expect(MAX_DAYS_COUNT).toBe(DEFAULT_SCHEDULER_CONFIG.relaxation.maxDaysCount)
  })

  it('allows a course to be split across classrooms (D-04)', () => {
    expect(DEFAULT_SCHEDULER_CONFIG.allowMultiRoomCourses).toBe(true)
  })

  it('stops a scheduling run after 60 seconds (D-05)', () => {
    expect(SCHEDULER_TIMEOUT_MS).toBe(60_000)
  })
})

describe('getSlotLabel', () => {
  it('returns the configured time range of a default slot', () => {
    expect(getSlotLabel(0)).toBe('09:00–11:00')
    expect(getSlotLabel(3)).toBe('16:30–18:30')
  })

  it('labels slots added by relaxation as extra slots, numbered from 1', () => {
    expect(getSlotLabel(4)).toBe('Extra slot 5')
    expect(getSlotLabel(5)).toBe('Extra slot 6')
  })

  it('gives every slot up to the relaxation limit a distinct label', () => {
    const labels = Array.from(
      { length: DEFAULT_SCHEDULER_CONFIG.relaxation.maxSlotsPerDay },
      (_, slotIndex) => getSlotLabel(slotIndex),
    )
    expect(new Set(labels).size).toBe(labels.length)
  })

  it('uses the labels it is given', () => {
    expect(getSlotLabel(1, ['A', 'B'])).toBe('B')
    expect(getSlotLabel(2, ['A', 'B'])).toBe('Extra slot 3')
  })

  it('rejects an index that is not a non-negative integer', () => {
    expect(() => getSlotLabel(-1)).toThrow(RangeError)
    expect(() => getSlotLabel(1.5)).toThrow(RangeError)
  })
})
