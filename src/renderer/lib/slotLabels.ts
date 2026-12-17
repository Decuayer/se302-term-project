import { getSlotLabel } from '../../core/config/defaults'
import type { Language } from '../content/messages'

const EXTRA_SLOT = /^Extra slot (\d+)$/

/**
 * The label every result view shows for a slot (D-02, #52): the label the schedule carries for
 * it, otherwise the shared default from `getSlotLabel`, so a slot no exam uses is labelled the
 * same way as a used one. The generic "Extra slot <n>" label of a slot added by relaxation is
 * translated for the Turkish interface; clock times are the same in both languages.
 */
export function slotLabel(
  slotIndex: number,
  carriedLabel: string | null | undefined,
  language: Language,
  customSlotLabels?: readonly string[],
): string {
  const label = carriedLabel?.trim() || getSlotLabel(slotIndex, customSlotLabels)
  const extra = EXTRA_SLOT.exec(label)
  return extra && language === 'tr' ? `Ek oturum ${extra[1]}` : label
}
