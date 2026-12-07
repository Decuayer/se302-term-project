# Team decisions

Decisions that close the open items of SRS Section 8 (team task T-0, issue #12). Each section gives the decision, the rationale, the tasks it affects, and the date and decider. The values are implemented in `src/core/config/defaults.ts` and `src/main/config.ts`, and are pinned by `tests/unit/config/defaults.test.ts`.

| ID   | Topic                     | Date       | Decided by                     |
| ---- | ------------------------- | ---------- | ------------------------------ |
| D-01 | Default exam period       | 07.12.2026 | Demir Cücü (project manager)   |
| D-02 | Slot time labels          | 07.12.2026 | Demir Cücü (project manager)   |
| D-03 | Relaxation limits         | 07.12.2026 | Demir Cücü (project manager)   |
| D-04 | Multi-classroom courses   | 07.12.2026 | Demir Cücü (project manager)   |
| D-05 | Scheduler timeout         | 07.12.2026 | Demir Cücü (project manager)   |

---

## D-01: Default exam period

**Decision.** The default exam period is **5 days × 4 slots per day**.

**Rationale.** It matches the instructor's example in `docs/md/description.md` ("the number of the days for the period is 5 … you have 4 slots in a day") and the Demo Mode timetable. With 20 courses, 20 slots give every course its own slot if needed.

**Affected tasks.** D4-2 (engine defaults), D5-2 (the day and slot inputs on the Import screen start from these values), D3-4 (candidate slots).

**Implementation.** `DEFAULT_SCHEDULER_CONFIG.daysCount = 5`, `slotsPerDay = 4`.

---

## D-02: Slot time labels

**Decision.**

| Slot index | Label         |
| ---------- | ------------- |
| 0          | 09:00–11:00   |
| 1          | 11:30–13:30   |
| 2          | 14:00–16:00   |
| 3          | 16:30–18:30   |

- Slots added by relaxation get generic labels: "Extra slot 5", "Extra slot 6" (1-based).
- The consecutive-slot rule (Rule 1, SR-02) uses **slot indexes, never clock times**. Two exams of a student on the same day must be at least 2 slot indexes apart (`minSlotGapPerStudent = 2`).
- The last slot of a day and the first slot of the next day are **not** consecutive.

**Rationale.** Two-hour exams with 30-minute breaks fit a normal working day. Using indexes keeps the rule independent of the labels, so extra slots and other label sets need no special handling.

**Affected tasks.** D3-1 (Rule 1 by index), D3-4 (candidate slots), D4-2 (`TimeSlot.timeLabel`), D4-3 (labels of added slots), the result views (D5-3, D5-4, D6-1, D6-2), which show `timeLabel` as given.

**Implementation.** `DEFAULT_SCHEDULER_CONFIG.slotLabels` and `getSlotLabel(slotIndex)`, which returns the configured label or `Extra slot <n>`.

---

## D-03: Relaxation limits (D4-3)

**Decision.** Used only when no valid schedule exists for the requested period:

1. Increase the slots per day one at a time, up to **6**.
2. Then increase the days one at a time, up to **10**.
3. Rule 1 (no consecutive slots, SR-02) and Rule 2 (at most two exams per student per day, SR-01) are **never** relaxed.
4. If no schedule exists at 6 slots × 10 days, return the SR-08 "no valid schedule" report.
5. The result records every relaxation step applied (`SchedulerRunResponse.relaxationsApplied`).

**Rationale.** The instructor allows adding slots or days but never relaxing the two student rules. Adding slots first keeps the exam period short. The limits keep the search bounded: 6 × 10 = 60 slots, three times the default.

**Affected tasks.** D4-3 (relaxation engine), D4-2 (retry loop), D3-6 (conflict report at the limit), D5-5 (relaxation warning toast), D5-2 (the day and slot inputs accept at most these limits).

**Implementation.** `DEFAULT_SCHEDULER_CONFIG.relaxation = { maxSlotsPerDay: 6, maxDaysCount: 10, order: ['addSlotPerDay', 'addDay'] }`. The IPC validators accept at most these values for a run request.

---

## D-04: Multi-classroom courses

**Decision.** One course's exam may be split across several classrooms **in the same slot**, but only when no single classroom can hold all its students.

- Prefer the smallest single classroom that fits.
- When a split is needed, use as few classrooms as possible.
- The combined capacity of the classrooms must be at least the course's student count (SR-03), and each part must fit its own classroom.
- A classroom never hosts more than one exam in a slot (SR-05).

**Representation.** A split exam is stored as **one `ExamAssignment` per classroom**, all with the same course and time slot, each holding the students seated in that classroom. `ExamAssignment` and `ExamAssignmentDto` keep a single `classroomId`, so the IPC contract and the result views stay unchanged. Queries by course (for example `Schedule.getExamsByCourse`) return every part of the course.

**Rationale.** Real classrooms differ in size, and a large course must still be schedulable. Splitting only when necessary keeps classroom usage low (SR-07). One assignment per classroom lets the classroom view show each part's own student count against that room's capacity.

**Affected tasks.** D3-3 (capacity check per part and combined), D3-4 (candidate slots must find enough free rooms in one slot), D4-2 (room choice and `getExamsByCourse` returning all parts), D4-4 (scoring of room usage), D2-4 (warning when a course exceeds the total capacity), D5-3 and D5-4 (views list each part).

**Implementation.** `DEFAULT_SCHEDULER_CONFIG.allowMultiRoomCourses = true`. The documentation comment on `ExamAssignment.classroomId` describes the representation.

---

## D-05: Scheduler timeout

**Decision.** Keep `SCHEDULER_TIMEOUT_MS` at **60 seconds** (`src/main/config.ts`).

**Rationale.** The D4-5 target is under 5 seconds for the sample data. 60 seconds leaves a wide margin for larger inputs and slower machines while still ending a stuck run with a clear `TIMEOUT` message.

**Affected tasks.** D1-4 (worker timeout), D4-5 (performance target), D4-6 (stress tests must stay under the limit or document it).

---

## Not covered by this record

- The final wording of SR-04, SR-05 and SR-08 (T-0 checklist) and the update of SRS Section 8 belong to the next SRS revision.
