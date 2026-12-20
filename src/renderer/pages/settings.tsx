/**
 * @file settings.tsx
 * @module renderer/pages
 *
 * Responsibility: Algorithm & System Settings screen. Separates section navigation
 * (segmented Tabs) from persistence actions (footer bar with unsaved status, Reset
 * confirmation modal, and Save button). Every setting includes a label, helper text,
 * and explicit unit.
 */
import { BuildingManager } from '../components/BuildingManager'
import Head from 'next/head'
import { useState } from 'react'
import {
  ALGORITHM_PRESETS,
  cloneAppSettings,
  SETTINGS_LIMITS,
  type AlgorithmPresetId,
} from '../../core/config/settings'
import type {
  AppSettingsDto,
  CourseOrderingStrategyDto,
  ExportFormat,
  RankingCriterionDto,
  RelaxationStepDto,
  RoomStrategyDto,
  SlotPreferenceDto,
} from '../../shared/ipcTypes'
import { setLanguage, useLanguage } from '../components/LanguageProvider'
import {
  Button,
  Card,
  CardHeader,
  Checkbox,
  FormField,
  Input,
  Modal,
  PageLayout,
  Select,
  Tabs,
} from '../components/ui'
import { useAppStore } from '../store/useAppStore'

type SettingsTab = 'campus' | 'algorithm' | 'period' | 'system'

function relaxOrderKey(order: RelaxationStepDto['kind'][]): string {
  if (order.length === 2 && order[0] === 'addSlotPerDay') return 'slotThenDay'
  if (order.length === 2 && order[0] === 'addDay') return 'dayThenSlot'
  if (order.length === 1 && order[0] === 'addSlotPerDay') return 'slotOnly'
  if (order.length === 1 && order[0] === 'addDay') return 'dayOnly'
  return 'slotThenDay'
}

function relaxKeyToOrder(key: string): RelaxationStepDto['kind'][] {
  switch (key) {
    case 'dayThenSlot':
      return ['addDay', 'addSlotPerDay']
    case 'slotOnly':
      return ['addSlotPerDay']
    case 'dayOnly':
      return ['addDay']
    default:
      return ['addSlotPerDay', 'addDay']
  }
}

export default function SettingsPage() {
  const { language, text } = useLanguage()
  const copy = text.settingsPage
  const persisted = useAppStore((state) => state.settings)
  const saveSettings = useAppStore((state) => state.saveSettings)
  const resetSettings = useAppStore((state) => state.resetSettings)
  const pushToast = useAppStore((state) => state.pushToast)

  const [tab, setTab] = useState<SettingsTab>('algorithm')
  const [draftOverride, setDraftOverride] = useState<AppSettingsDto | null>(null)
  const [saving, setSaving] = useState(false)
  const [resetModalOpen, setResetModalOpen] = useState(false)

  const draft = draftOverride ?? persisted
  const setDraft = (next: AppSettingsDto) => setDraftOverride(cloneAppSettings(next))

  const isDirty = draftOverride !== null && JSON.stringify(draft) !== JSON.stringify(persisted)

  function moveCriterion(index: number, delta: -1 | 1) {
    const nextIndex = index + delta
    if (nextIndex < 0 || nextIndex >= draft.algorithm.priorityOrder.length) return
    const nextOrder = [...draft.algorithm.priorityOrder]
    const [moved] = nextOrder.splice(index, 1)
    nextOrder.splice(nextIndex, 0, moved)
    setDraft({
      ...draft,
      algorithm: { ...draft.algorithm, priorityOrder: nextOrder },
    })
  }

  function applyPreset(presetId: AlgorithmPresetId) {
    const preset = ALGORITHM_PRESETS[presetId]
    setDraft({
      ...draft,
      algorithm: {
        ...draft.algorithm,
        priorityOrder: [...preset.priorityOrder],
        roomStrategy: preset.roomStrategy,
        courseOrdering: preset.courseOrdering,
        slotPreference: preset.slotPreference,
        scoringWeights: { ...preset.scoringWeights },
      },
    })
  }

  async function handleSave() {
    setSaving(true)
    try {
      const result = await saveSettings(draft)
      if (result.ok) {
        setDraftOverride(null)
        pushToast('success', copy.savedToast)
      } else {
        pushToast('error', result.error.message, undefined, { errorCode: result.error.code })
      }
    } finally {
      setSaving(false)
    }
  }

  async function handleConfirmReset() {
    setResetModalOpen(false)
    setSaving(true)
    try {
      const result = await resetSettings()
      if (result.ok) {
        setDraftOverride(null)
        pushToast('info', copy.resetToast)
      } else {
        pushToast('error', result.error.message, undefined, { errorCode: result.error.code })
      }
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <Head>
        <title>{`${text.settings} - Exam Scheduler`}</title>
      </Head>
      <PageLayout title={text.settings} description={text.settingsSubtitle}>
        {/* Dedicated In-Page Section Navigation (separated from actions) */}
        <div
          className="flex flex-wrap items-center justify-between gap-3"
          data-tour="settings-tabs"
        >
          <Tabs
            ariaLabel={copy.tabsLabel}
            variant="segmented"
            value={tab}
            onChange={setTab}
            items={[
              { value: 'algorithm', label: copy.tabs.algorithm },
              { value: 'period', label: copy.tabs.period },
              { value: 'system', label: copy.tabs.system },
              { value: 'campus', label: text.buildings.title },
            ]}
          />
        </div>

        {tab === 'campus' && (
          <Card role="tabpanel">
            <BuildingManager settings />
          </Card>
        )}
        {/* TAB 1: ALGORITHM & PRIORITIES */}
        {tab === 'algorithm' && (
          <div className="grid w-full min-w-0 gap-5" role="tabpanel">
            <Card>
              <CardHeader title={copy.presetsHeading} description={copy.presetsHint} />
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {(
                  ['balanced', 'minimizeRooms', 'dayBalanceFirst', 'chronologicalFirst'] as const
                ).map((presetId) => {
                  const preset = ALGORITHM_PRESETS[presetId]
                  const active =
                    draft.algorithm.roomStrategy === preset.roomStrategy &&
                    draft.algorithm.priorityOrder.join(',') === preset.priorityOrder.join(',')
                  return (
                    <button
                      key={presetId}
                      type="button"
                      aria-pressed={active}
                      onClick={() => applyPreset(presetId)}
                      className={[
                        'grid content-start gap-1.5 rounded-[12px] border p-3.5 text-start transition-colors',
                        active
                          ? 'border-[var(--color-accent-500)] bg-[var(--color-accent-50)] ring-1 ring-[var(--color-accent-500)]'
                          : 'border-[var(--color-border-subtle)] bg-[var(--color-surface-card)] hover:border-[var(--color-primary-500)]',
                      ].join(' ')}
                    >
                      <span className="text-sm font-semibold text-[var(--color-primary-900)]">
                        {copy.presets[presetId].title}
                      </span>
                      <span className="type-caption text-[var(--color-ink-secondary)]">
                        {copy.presets[presetId].desc}
                      </span>
                    </button>
                  )
                })}
              </div>
            </Card>

            <Card aria-labelledby="lex-priority-heading">
              <CardHeader
                title={copy.lexHeading}
                description={copy.lexHint}
                headingId="lex-priority-heading"
              />

              <div className="flex flex-wrap items-center gap-1.5 rounded-[12px] border border-[var(--color-primary-200)] bg-[var(--color-primary-50)] px-3.5 py-2.5 text-xs font-semibold text-[var(--color-primary-900)]">
                {draft.algorithm.priorityOrder.map((criterion, index) => (
                  <span key={criterion} className="inline-flex items-center gap-1.5">
                    <span className="rounded-[var(--radius-control)] bg-[var(--color-surface-card)] px-2.5 py-1 shadow-2xs">
                      {index + 1}. {copy.criteria[criterion].title}
                    </span>
                    {index < draft.algorithm.priorityOrder.length - 1 && (
                      <span aria-hidden="true" className="text-[var(--color-accent-700)]">
                        →
                      </span>
                    )}
                  </span>
                ))}
              </div>

              <ol className="grid gap-2.5" data-testid="lexicographic-priority-list">
                {draft.algorithm.priorityOrder.map((criterion: RankingCriterionDto, index) => (
                  <li
                    key={criterion}
                    data-criterion={criterion}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-[12px] border border-[var(--color-border-subtle)] bg-[var(--color-surface-card)] px-4 py-3"
                  >
                    <div className="flex min-w-0 flex-1 items-start gap-3">
                      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[var(--color-primary-900)] text-sm font-bold text-white tabular-nums">
                        {index + 1}
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[var(--color-ink-primary)]">
                          {copy.criteria[criterion].title}{' '}
                          <span className="type-caption ms-1 font-normal">
                            ({copy.priorityRank(index + 1)})
                          </span>
                        </p>
                        <p className="type-caption mt-0.5 text-[var(--color-ink-secondary)]">
                          {copy.criteria[criterion].desc}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Button
                        variant="secondary"
                        size="sm"
                        disabled={index === 0}
                        aria-label={`${copy.moveUp}: ${copy.criteria[criterion].title}`}
                        onClick={() => moveCriterion(index, -1)}
                      >
                        ↑ {copy.moveUp}
                      </Button>
                      <Button
                        variant="secondary"
                        size="sm"
                        disabled={index === draft.algorithm.priorityOrder.length - 1}
                        aria-label={`${copy.moveDown}: ${copy.criteria[criterion].title}`}
                        onClick={() => moveCriterion(index, 1)}
                      >
                        ↓ {copy.moveDown}
                      </Button>
                    </div>
                  </li>
                ))}
              </ol>
            </Card>

            <Card>
              <CardHeader title={copy.heuristicsHeading} description={copy.heuristicsHint} />
              <div className="grid gap-4 md:grid-cols-2">
                <FormField
                  label={copy.roomStrategy}
                  htmlFor="setting-room-strategy"
                  helperText={copy.roomStrategyHint}
                >
                  <Select
                    id="setting-room-strategy"
                    value={draft.algorithm.roomStrategy}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        algorithm: {
                          ...draft.algorithm,
                          roomStrategy: e.currentTarget.value as RoomStrategyDto,
                        },
                      })
                    }
                  >
                    <option value="balanced">{copy.roomStrategies.balanced}</option>
                    <option value="minimizeRooms">{copy.roomStrategies.minimizeRooms}</option>
                  </Select>
                </FormField>

                <FormField
                  label={copy.courseOrdering}
                  htmlFor="setting-course-ordering"
                  helperText={copy.courseOrderingHint}
                >
                  <Select
                    id="setting-course-ordering"
                    value={draft.algorithm.courseOrdering}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        algorithm: {
                          ...draft.algorithm,
                          courseOrdering: e.currentTarget.value as CourseOrderingStrategyDto,
                        },
                      })
                    }
                  >
                    <option value="degreeThenSize">{copy.courseOrderings.degreeThenSize}</option>
                    <option value="sizeThenDegree">{copy.courseOrderings.sizeThenDegree}</option>
                    <option value="codeAsc">{copy.courseOrderings.codeAsc}</option>
                  </Select>
                </FormField>

                <FormField
                  label={copy.slotPreference}
                  htmlFor="setting-slot-preference"
                  helperText={copy.slotPreferenceHint}
                >
                  <Select
                    id="setting-slot-preference"
                    value={draft.algorithm.slotPreference}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        algorithm: {
                          ...draft.algorithm,
                          slotPreference: e.currentTarget.value as SlotPreferenceDto,
                        },
                      })
                    }
                  >
                    <option value="earliest">{copy.slotPreferences.earliest}</option>
                    <option value="latest">{copy.slotPreferences.latest}</option>
                  </Select>
                </FormField>

                <div className="grid grid-cols-2 gap-3">
                  <FormField
                    label={copy.dayBalanceWeight}
                    htmlFor="setting-day-weight"
                    unit={copy.units.weight}
                    helperText={copy.dayBalanceWeightHint}
                  >
                    <Input
                      id="setting-day-weight"
                      type="number"
                      min={SETTINGS_LIMITS.minWeight}
                      max={SETTINGS_LIMITS.maxWeight}
                      step={0.5}
                      value={draft.algorithm.scoringWeights.dayBalance}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          algorithm: {
                            ...draft.algorithm,
                            scoringWeights: {
                              ...draft.algorithm.scoringWeights,
                              dayBalance: Number(e.currentTarget.value) || 0,
                            },
                          },
                        })
                      }
                    />
                  </FormField>

                  <FormField
                    label={copy.classroomUsageWeight}
                    htmlFor="setting-room-weight"
                    unit={copy.units.weight}
                    helperText={copy.classroomUsageWeightHint}
                  >
                    <Input
                      id="setting-room-weight"
                      type="number"
                      min={SETTINGS_LIMITS.minWeight}
                      max={SETTINGS_LIMITS.maxWeight}
                      step={0.5}
                      value={draft.algorithm.scoringWeights.classroomUsage}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          algorithm: {
                            ...draft.algorithm,
                            scoringWeights: {
                              ...draft.algorithm.scoringWeights,
                              classroomUsage: Number(e.currentTarget.value) || 0,
                            },
                          },
                        })
                      }
                    />
                  </FormField>
                </div>
              </div>

              <div className="border-t border-[var(--color-border-subtle)] pt-3">
                <Checkbox
                  label={copy.allowMultiRoom}
                  helperText={copy.allowMultiRoomHint}
                  checked={draft.algorithm.allowMultiRoomCourses}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      algorithm: {
                        ...draft.algorithm,
                        allowMultiRoomCourses: e.currentTarget.checked,
                      },
                    })
                  }
                />
              </div>
            </Card>
          </div>
        )}

        {/* TAB 2: EXAM PERIOD, SLOT LABELS & AUTOMATIC EXTENSION */}
        {tab === 'period' && (
          <div className="grid w-full min-w-0 gap-5" role="tabpanel">
            <Card>
              <CardHeader title={copy.periodHeading} description={copy.periodHint} />
              <div className="grid items-start gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <FormField
                  label={copy.defaultDays}
                  htmlFor="setting-default-days"
                  unit={copy.units.days}
                  helperText={copy.defaultDaysHint}
                >
                  <Input
                    id="setting-default-days"
                    type="number"
                    min={SETTINGS_LIMITS.minDays}
                    max={draft.relaxation.maxDaysCount}
                    value={draft.period.defaultDaysCount}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        period: {
                          ...draft.period,
                          defaultDaysCount: Math.max(
                            1,
                            Math.min(
                              draft.relaxation.maxDaysCount,
                              Number(e.currentTarget.value) || 1,
                            ),
                          ),
                        },
                      })
                    }
                  />
                </FormField>

                <FormField
                  label={copy.defaultSlots}
                  htmlFor="setting-default-slots"
                  unit={copy.units.slots}
                  helperText={copy.defaultSlotsHint}
                >
                  <Input
                    id="setting-default-slots"
                    type="number"
                    min={SETTINGS_LIMITS.minSlotsPerDay}
                    max={draft.relaxation.maxSlotsPerDay}
                    value={draft.period.defaultSlotsPerDay}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        period: {
                          ...draft.period,
                          defaultSlotsPerDay: Math.max(
                            1,
                            Math.min(
                              draft.relaxation.maxSlotsPerDay,
                              Number(e.currentTarget.value) || 1,
                            ),
                          ),
                        },
                      })
                    }
                  />
                </FormField>

                <FormField
                  label={copy.startDate}
                  htmlFor="setting-start-date"
                  helperText={copy.startDateHint}
                >
                  <Input
                    id="setting-start-date"
                    type="date"
                    value={draft.period.startDate ?? ''}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        period: {
                          ...draft.period,
                          startDate: e.currentTarget.value || null,
                        },
                      })
                    }
                  />
                </FormField>
              </div>

              <Checkbox
                label={copy.skipWeekends}
                helperText={copy.skipWeekendsHint}
                checked={draft.period.skipWeekends}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    period: { ...draft.period, skipWeekends: e.currentTarget.checked },
                  })
                }
              />

              <div className="border-t border-[var(--color-border-subtle)] pt-4">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold text-[var(--color-primary-900)]">
                      {copy.slotLabelsHeading}
                    </h3>
                    <p className="type-caption">{copy.slotLabelsHint}</p>
                  </div>
                  {draft.period.slotLabels.length < SETTINGS_LIMITS.maxSlotsPerDay && (
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() =>
                        setDraft({
                          ...draft,
                          period: {
                            ...draft.period,
                            slotLabels: [
                              ...draft.period.slotLabels,
                              copy.extraSlotLabel(draft.period.slotLabels.length + 1),
                            ],
                          },
                        })
                      }
                    >
                      + {copy.addSlotLabel}
                    </Button>
                  )}
                </div>
                <div className="grid gap-2.5 sm:grid-cols-2">
                  {draft.period.slotLabels.map((label, idx) => (
                    <div key={idx} className="flex items-center gap-2">
                      <label
                        htmlFor={`slot-label-${idx}`}
                        className="w-20 shrink-0 text-xs font-semibold text-[var(--color-ink-secondary)]"
                      >
                        {copy.slotIndexLabel(idx + 1)}
                      </label>
                      <Input
                        id={`slot-label-${idx}`}
                        type="text"
                        value={label}
                        placeholder={copy.slotLabelPlaceholder}
                        onChange={(e) => {
                          const next = [...draft.period.slotLabels]
                          next[idx] = e.currentTarget.value
                          setDraft({ ...draft, period: { ...draft.period, slotLabels: next } })
                        }}
                      />
                      {draft.period.slotLabels.length > 1 && (
                        <Button
                          variant="danger"
                          size="sm"
                          onClick={() => {
                            const next = draft.period.slotLabels.filter((_, i) => i !== idx)
                            setDraft({ ...draft, period: { ...draft.period, slotLabels: next } })
                          }}
                        >
                          {copy.removeSlot}
                        </Button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </Card>

            <Card>
              <CardHeader title={copy.relaxHeading} description={copy.relaxHint} />
              <Checkbox
                label={copy.relaxEnabled}
                helperText={copy.relaxEnabledHint}
                checked={draft.relaxation.enabled}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    relaxation: { ...draft.relaxation, enabled: e.currentTarget.checked },
                  })
                }
              />

              <div className="grid gap-4 sm:grid-cols-3">
                <FormField
                  label={copy.relaxOrder}
                  htmlFor="setting-relax-order"
                  helperText={copy.relaxOrderHint}
                >
                  <Select
                    id="setting-relax-order"
                    disabled={!draft.relaxation.enabled}
                    value={relaxOrderKey(draft.relaxation.order)}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        relaxation: {
                          ...draft.relaxation,
                          order: relaxKeyToOrder(e.currentTarget.value),
                        },
                      })
                    }
                  >
                    <option value="slotThenDay">{copy.relaxOrders.slotThenDay}</option>
                    <option value="dayThenSlot">{copy.relaxOrders.dayThenSlot}</option>
                    <option value="slotOnly">{copy.relaxOrders.slotOnly}</option>
                    <option value="dayOnly">{copy.relaxOrders.dayOnly}</option>
                  </Select>
                </FormField>

                <FormField
                  label={copy.maxSlots}
                  htmlFor="setting-max-slots"
                  unit={copy.units.slots}
                  helperText={copy.maxSlotsHint}
                >
                  <Input
                    id="setting-max-slots"
                    type="number"
                    min={SETTINGS_LIMITS.minSlotsPerDay}
                    max={SETTINGS_LIMITS.maxSlotsPerDay}
                    value={draft.relaxation.maxSlotsPerDay}
                    onChange={(e) => {
                      const maxSlots = Math.max(
                        1,
                        Math.min(
                          SETTINGS_LIMITS.maxSlotsPerDay,
                          Number(e.currentTarget.value) || 1,
                        ),
                      )
                      setDraft({
                        ...draft,
                        relaxation: { ...draft.relaxation, maxSlotsPerDay: maxSlots },
                        period: {
                          ...draft.period,
                          defaultSlotsPerDay: Math.min(draft.period.defaultSlotsPerDay, maxSlots),
                        },
                      })
                    }}
                  />
                </FormField>

                <FormField
                  label={copy.maxDays}
                  htmlFor="setting-max-days"
                  unit={copy.units.days}
                  helperText={copy.maxDaysHint}
                >
                  <Input
                    id="setting-max-days"
                    type="number"
                    min={SETTINGS_LIMITS.minDays}
                    max={SETTINGS_LIMITS.maxDays}
                    value={draft.relaxation.maxDaysCount}
                    onChange={(e) => {
                      const maxDays = Math.max(
                        1,
                        Math.min(SETTINGS_LIMITS.maxDays, Number(e.currentTarget.value) || 1),
                      )
                      setDraft({
                        ...draft,
                        relaxation: { ...draft.relaxation, maxDaysCount: maxDays },
                        period: {
                          ...draft.period,
                          defaultDaysCount: Math.min(draft.period.defaultDaysCount, maxDays),
                        },
                      })
                    }}
                  />
                </FormField>
              </div>
            </Card>

            <Card className="border-s-4 border-s-[var(--color-primary-900)]">
              <CardHeader title={copy.hardRulesHeading} description={copy.hardRulesHint} />
              <ul className="grid gap-2.5 sm:grid-cols-2">
                {copy.hardRules.map((rule) => (
                  <li
                    key={rule.id}
                    className="flex items-start gap-2.5 rounded-[12px] border border-[var(--color-border-subtle)] bg-[var(--color-surface-subtle)] px-3.5 py-2.5 text-sm"
                  >
                    <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-[var(--color-primary-900)] text-xs font-bold text-white">
                      {rule.id}
                    </span>
                    <span className="text-[var(--color-ink-secondary)]">{rule.text}</span>
                  </li>
                ))}
              </ul>
            </Card>
          </div>
        )}

        {/* TAB 3: SYSTEM & EXPORT PREFERENCES */}
        {tab === 'system' && (
          <div className="grid w-full min-w-0 gap-5" role="tabpanel">
            <Card>
              <CardHeader title={copy.systemHeading} description={copy.systemHint} />
              <div className="grid gap-4 md:grid-cols-2">
                <FormField
                  label={copy.interfaceLanguage}
                  htmlFor="setting-language"
                  helperText={copy.interfaceLanguageHint}
                >
                  <Select
                    id="setting-language"
                    value={language}
                    onChange={(e) => setLanguage(e.currentTarget.value === 'en' ? 'en' : 'tr')}
                  >
                    <option value="tr">{copy.languageOptionTr}</option>
                    <option value="en">{copy.languageOptionEn}</option>
                  </Select>
                </FormField>

                <FormField
                  label={copy.schedulerTimeout}
                  htmlFor="setting-timeout"
                  unit={copy.units.seconds}
                  helperText={copy.schedulerTimeoutHint}
                >
                  <Input
                    id="setting-timeout"
                    type="number"
                    min={SETTINGS_LIMITS.minTimeoutSec}
                    max={SETTINGS_LIMITS.maxTimeoutSec}
                    value={draft.system.schedulerTimeoutSec}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        system: {
                          ...draft.system,
                          schedulerTimeoutSec: Math.max(
                            SETTINGS_LIMITS.minTimeoutSec,
                            Math.min(
                              SETTINGS_LIMITS.maxTimeoutSec,
                              Number(e.currentTarget.value) || 60,
                            ),
                          ),
                        },
                      })
                    }
                  />
                </FormField>

                <FormField
                  label={copy.institutionName}
                  htmlFor="setting-institution"
                  helperText={copy.institutionNameHint}
                >
                  <Input
                    id="setting-institution"
                    type="text"
                    maxLength={120}
                    value={draft.system.institutionName}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        system: { ...draft.system, institutionName: e.currentTarget.value },
                      })
                    }
                  />
                </FormField>

                <FormField
                  label={copy.examTermTitle}
                  htmlFor="setting-term-title"
                  helperText={copy.examTermTitleHint}
                >
                  <Input
                    id="setting-term-title"
                    type="text"
                    maxLength={120}
                    value={draft.system.examTermTitle}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        system: { ...draft.system, examTermTitle: e.currentTarget.value },
                      })
                    }
                  />
                </FormField>

                <FormField
                  label={copy.defaultPageSize}
                  htmlFor="setting-page-size"
                  unit={copy.units.rows}
                  helperText={copy.defaultPageSizeHint}
                >
                  <Select
                    id="setting-page-size"
                    value={draft.system.defaultPageSize}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        system: { ...draft.system, defaultPageSize: Number(e.currentTarget.value) },
                      })
                    }
                  >
                    {SETTINGS_LIMITS.pageSizes.map((size) => (
                      <option key={size} value={size}>
                        {size === 0 ? copy.pageSizeAll : copy.pageSizeRows(size)}
                      </option>
                    ))}
                  </Select>
                </FormField>
              </div>
            </Card>

            <Card>
              <CardHeader title={copy.exportHeading} description={copy.exportHint} />
              <div className="grid gap-4 md:grid-cols-2">
                <FormField
                  label={copy.defaultExportFormat}
                  htmlFor="setting-export-format"
                  helperText={copy.defaultExportFormatHint}
                >
                  <Select
                    id="setting-export-format"
                    value={draft.export.defaultFormat}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        export: {
                          ...draft.export,
                          defaultFormat: e.currentTarget.value as ExportFormat,
                        },
                      })
                    }
                  >
                    <option value="xlsx">{copy.exportFormats.xlsx}</option>
                    <option value="csv">{copy.exportFormats.csv}</option>
                    <option value="pdf">{copy.exportFormats.pdf}</option>
                  </Select>
                </FormField>

                <FormField
                  label={copy.csvDelimiter}
                  htmlFor="setting-csv-delimiter"
                  helperText={copy.csvDelimiterHint}
                >
                  <Select
                    id="setting-csv-delimiter"
                    value={draft.export.csvDelimiter}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        export: {
                          ...draft.export,
                          csvDelimiter: e.currentTarget.value === ';' ? ';' : ',',
                        },
                      })
                    }
                  >
                    <option value=",">{copy.csvComma}</option>
                    <option value=";">{copy.csvSemicolon}</option>
                  </Select>
                </FormField>
              </div>

              <div className="grid gap-3 border-t border-[var(--color-border-subtle)] pt-3">
                <Checkbox
                  label={copy.csvIncludeBom}
                  helperText={copy.csvIncludeBomHint}
                  checked={draft.export.csvIncludeBom}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      export: { ...draft.export, csvIncludeBom: e.currentTarget.checked },
                    })
                  }
                />

                <Checkbox
                  label={copy.includeSignature}
                  helperText={copy.includeSignatureHint}
                  checked={draft.export.includeSignatureColumn}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      export: { ...draft.export, includeSignatureColumn: e.currentTarget.checked },
                    })
                  }
                />

                <Checkbox
                  label={copy.includeRostersInFull}
                  helperText={copy.includeRostersInFullHint}
                  checked={draft.export.includeStudentRostersInFullExport}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      export: {
                        ...draft.export,
                        includeStudentRostersInFullExport: e.currentTarget.checked,
                      },
                    })
                  }
                />
              </div>
            </Card>
          </div>
        )}

        {(tab !== 'campus' || isDirty) && (
          <Card
            as="div"
            padding="none"
            className="sticky bottom-0 z-10 flex flex-wrap items-center justify-between gap-3 bg-[var(--color-surface-card)] px-5 py-3.5 shadow-[var(--shadow-elevated)]"
            data-testid="settings-footer-bar"
          >
            <p
              role="status"
              className="inline-flex items-center gap-2 text-sm font-medium text-[var(--color-ink-secondary)]"
            >
              <span
                aria-hidden="true"
                className={[
                  'h-2.5 w-2.5 rounded-full',
                  isDirty ? 'bg-[var(--color-accent-500)]' : 'bg-[var(--color-success-700)]',
                ].join(' ')}
              />
              <span>{isDirty ? copy.unsaved : copy.savedStatus}</span>
            </p>

            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="ghost"
                size="md"
                disabled={saving}
                onClick={() => setResetModalOpen(true)}
              >
                {copy.reset}
              </Button>
              <Button
                variant="primary"
                size="md"
                loading={saving}
                disabled={saving || !isDirty}
                onClick={() => void handleSave()}
              >
                {saving ? copy.saving : copy.save}
              </Button>
            </div>
          </Card>
        )}

        <Modal
          open={resetModalOpen}
          title={copy.resetModalTitle}
          onClose={() => setResetModalOpen(false)}
          closeLabel={copy.cancel}
          size="sm"
          testId="settings-reset-modal"
          footer={
            <>
              <Button variant="secondary" onClick={() => setResetModalOpen(false)}>
                {copy.cancel}
              </Button>
              <Button variant="danger" onClick={() => void handleConfirmReset()}>
                {copy.resetConfirm}
              </Button>
            </>
          }
        >
          <p className="type-body text-[var(--color-ink-secondary)]">
            {copy.resetModalDescription}
          </p>
        </Modal>
      </PageLayout>
    </>
  )
}
