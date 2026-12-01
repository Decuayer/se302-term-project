/**
 * @file students.tsx
 * @module renderer/pages
 *
 * Responsibility: Student Schedule view. Search for a student ID and list that
 * student's exams (day, time, course, classroom), with a calendar view per day.
 *
 * Owner: Utku Durmaz (Frontend - Matrix & Student) - D6-1
 * References: architecture.png (Student Schedule View), SRS FR-10, Sec. 7
 */
import Head from 'next/head'
import { PageHeader } from '../components/PageHeader'
import { useState } from 'react'
import type { ExamAssignmentDto } from '../../shared/ipcTypes'
import { DataTable } from '../components/DataTable'
import type { DataTableColumn } from '../components/DataTable'
import { StudentCalendarCard } from '../components/StudentCalendarCard'
import { useAppStore } from '../store/useAppStore'

const columns: DataTableColumn<ExamAssignmentDto>[] = [
  { key: 'day', header: 'Day', render: (exam) => `Day ${exam.timeSlot.dayIndex + 1}` },
  { key: 'slot', header: 'Slot', render: (exam) => exam.timeSlot.timeLabel },
  { key: 'course', header: 'Course', render: (exam) => exam.courseId },
  { key: 'classroom', header: 'Classroom', render: (exam) => exam.classroomId },
]

export default function StudentsPage() {
  const schedule = useAppStore((state) => state.schedule)
  const [studentId, setStudentId] = useState('')

  const assignments = schedule?.assignments ?? []

  const allStudentIds = [...new Set(assignments.flatMap((exam) => exam.studentIds))].sort()
  const isValidStudent = allStudentIds.includes(studentId)

  const studentExams = assignments
    .filter((exam) => exam.studentIds.includes(studentId))
    .sort(
      (a, b) =>
        a.timeSlot.dayIndex - b.timeSlot.dayIndex || a.timeSlot.slotIndex - b.timeSlot.slotIndex,
    )

  const days = Array.from({ length: schedule?.daysCount ?? 0 }, (_, dayIndex) => dayIndex)
  const slotLabels = Array.from(
    { length: schedule?.slotsPerDay ?? 0 },
    (_, slotIndex) =>
      assignments.find((exam) => exam.timeSlot.slotIndex === slotIndex)?.timeSlot.timeLabel ??
      `Slot ${slotIndex + 1}`,
  )

  return (
    <>
      <Head>
        <title>Students - Exam Scheduler</title>
      </Head>
      <PageHeader
        title="Student Schedules"
        subtitle="Find a student to see their exam timetable."
      />

      {!schedule ? (
        <p>No schedule yet. Import the files and generate a schedule first.</p>
      ) : (
        <>
          <label>
            Student ID{' '}
            <input
              className="border"
              list="student-ids"
              value={studentId}
              onChange={(event) => setStudentId(event.target.value)}
              placeholder="e.g. Std_ID_017"
            />
          </label>
          <datalist id="student-ids">
            {allStudentIds.map((id) => (
              <option key={id} value={id} />
            ))}
          </datalist>

          {!isValidStudent ? (
            <p>Type a student ID and pick it from the list.</p>
          ) : (
            <>
              <DataTable
                columns={columns}
                rows={studentExams}
                getRowKey={(exam) => `${exam.courseId}-${exam.classroomId}`}
              />

              <div>
                {days.map((dayIndex) => (
                  <StudentCalendarCard
                    key={dayIndex}
                    dayIndex={dayIndex}
                    slotLabels={slotLabels}
                    exams={studentExams.filter((exam) => exam.timeSlot.dayIndex === dayIndex)}
                  />
                ))}
              </div>
            </>
          )}
        </>
      )}
    </>
  )
}
