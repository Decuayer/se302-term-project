/** A successful SchedulerRunResponse shared by the fixtures. */
export const RESULT = {
  success: true,
  schedule: {
    daysCount: 5,
    slotsPerDay: 4,
    assignments: [
      {
        courseId: 'CourseCode_01',
        classroomId: 'Classroom_01',
        timeSlot: { dayIndex: 0, slotIndex: 0, timeLabel: '09:00' },
        studentIds: ['Std_ID_001'],
      },
    ],
  },
  relaxationsApplied: [],
  conflictReport: null,
  stats: { elapsedMs: 1, backtrackCount: 0, usedClassroomCount: 1, usedDayCount: 1, score: 1 },
  errorMessage: null,
}
