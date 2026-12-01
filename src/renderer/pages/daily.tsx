/**
 * @file daily.tsx
 * @module renderer/pages
 *
 * Responsibility: Daily Slot Matrix view. Overall timetable with days as columns and
 * slots as rows; each cell lists the exams held in that slot.
 *
 * Owner: Utku Durmaz (Frontend - Matrix & Student) - D6-2
 * References: architecture.png (Daily Slot Matrix View), SRS FR-13
 */
import Head from 'next/head'
import { useState } from 'react'
import { PageHeader } from '../components/PageHeader'
import { SlotCard } from '../components/SlotCard'
import { useAppStore } from '../store/useAppStore'

export default function DailyPage() {
  const schedule = useAppStore((state) => state.schedule)
  const [selectedCourseId, setSelectedCourseId] = useState<string | null>(null)

  const assignments = schedule?.assignments ?? []
  const days = Array.from({ length: schedule?.daysCount ?? 0 }, (_, dayIndex) => dayIndex)
  const slots = Array.from({ length: schedule?.slotsPerDay ?? 0 }, (_, slotIndex) => slotIndex)

  const slotLabel = (slotIndex: number) =>
    assignments.find((exam) => exam.timeSlot.slotIndex === slotIndex)?.timeSlot.timeLabel ??
    `Slot ${slotIndex + 1}`

  const selectedExam = assignments.find((exam) => exam.courseId === selectedCourseId)

  return (
    <>
      <Head>
        <title>Daily Slots - Exam Scheduler</title>
      </Head>
      <PageHeader title="Daily Slot Matrix" subtitle="All exams by day and time slot." />

      {!schedule ? (
        <p>No schedule yet. Import the files and generate a schedule first.</p>
      ) : (
        <>
          <p>
            {assignments.length} exams in {days.length} days
          </p>

          <div className="overflow-x-auto">
            <table>
              <thead>
                <tr>
                  <th className="border p-2">Slot</th>
                  {days.map((dayIndex) => (
                    <th key={dayIndex} className="border p-2">
                      Day {dayIndex + 1}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {slots.map((slotIndex) => (
                  <tr key={slotIndex}>
                    <th className="border p-2">{slotLabel(slotIndex)}</th>
                    {days.map((dayIndex) => (
                      <td key={dayIndex} className="border p-2 align-top">
                        {assignments
                          .filter(
                            (exam) =>
                              exam.timeSlot.dayIndex === dayIndex &&
                              exam.timeSlot.slotIndex === slotIndex,
                          )
                          .map((exam) => (
                            <SlotCard
                              key={`${exam.courseId}-${exam.classroomId}`}
                              assignment={exam}
                              onSelect={setSelectedCourseId}
                            />
                          ))}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {selectedExam && (
            <p>
              {selectedExam.courseId}: Day {selectedExam.timeSlot.dayIndex + 1},{' '}
              {selectedExam.timeSlot.timeLabel}, {selectedExam.classroomId},{' '}
              {selectedExam.studentIds.length} students
            </p>
          )}
        </>
      )}
    </>
  )
}
