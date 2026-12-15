# Team decisions

Decisions that close the open items of SRS Section 8 (team task T-0, issue #12). This record replaces "SRS Section 8 – Items to finalize"; the submitted Milestone 1 PDF (`docs/Software_Requirements_Specification.pdf`) stays unchanged. Each section gives the decision, the rationale, the tasks it affects, and the date and decider. The values are implemented in `src/core/config/defaults.ts` and `src/main/config.ts`, and are pinned by `tests/unit/config/defaults.test.ts`.

| ID   | Topic                     | Date       | Decided by                     |
| ---- | ------------------------- | ---------- | ------------------------------ |
| D-01 | Default exam period       | 07.12.2026 | Demir Cücü (project manager)   |
| D-02 | Slot time labels          | 07.12.2026 | Demir Cücü (project manager)   |
| D-03 | Relaxation limits         | 07.12.2026 | Demir Cücü (project manager)   |
| D-04 | Multi-classroom courses   | 07.12.2026 | Demir Cücü (project manager)   |
| D-05 | Scheduler timeout         | 07.12.2026 | Demir Cücü (project manager)   |
| D-06 | Confirmation of SR-04, SR-05 and SR-08 | 07.12.2026 | Demir Cücü (project manager) |
| D-07 | Schedule result carries classrooms and student IDs | 07.12.2026 | Demir Cücü (project manager, IPC contract owner) |
| D-08 | Product name and app icon | 11.12.2026 | Demir Cücü (project manager) |
| D-04 amendment | Room preference | 11.12.2026 | Demir Cücü (project manager) |
| D-09 | Release scope of v1.0.0 | 11.12.2026 | Demir Cücü (project manager) |
| D-10 | Room and day distribution | 15.12.2026 | Demir Cücü (project manager) |

---

## D-01: Default exam period

**Decision.** The default exam period is **5 days × 4 slots per day**.

**Rationale.** It matches the instructor's example in `docs/md/description.md` ("the number of the days for the period is 5 … you have 4 slots in a day") and the Demo Mode timetable. With 20 courses, 20 slots give every course its own slot if needed.

**Affected tasks.** D4-2 (engine defaults), D5-2 (the day and slot inputs on the Import screen start from these values), D3-4 (candidate slots).

**Implementation.** `DEFAULT_SCHEDULER_CONFIG.daysCount = 5`, `slotsPerDay = 4`.

**Note on the sample data (08.12.2026).** The sample data cannot be scheduled in 5 days × 4 slots. All 190 pairs of its 20 courses share at least one student, so no two of them may be in the same slot or in consecutive slots (SR-02, SR-04). That allows at most 2 exams per day with 4 slots and 3 with 5 or 6 slots: 5 × 4 holds at most 10 of the 20 exams, so "20 slots for 20 courses" in the rationale above is not enough for this data. The default **stays 5 × 4**, as in the instructor's example. The relaxation of D-03 reaches 7 days × 6 slots (5×5 → 5×6 → 6×6 → 7×6), the smallest period on its path, and finds a schedule there in about 20 ms with 0 violations (engine of PR #43, run with test stand-ins for the unfinished D3 checks). This is the intended behaviour, and the result reports the relaxation steps to the user (`relaxationsApplied`, listed on the dashboard). The Milestone 2 design document reached the same 7 × 6 result.

---

## D-02: Slot time labels

**Decision.**

| Slot index | Label         |
| ---------- | ------------- |
| 0          | 09:00–11:00   |
| 1          | 11:30–13:30   |
| 2          | 14:00–16:00   |
| 3          | 16:30–18:30   |

- Slots added by relaxation get generic labels: "Extra slot 5", "Extra slot 6" (1-based). **TR: "Ek oturum n"** ("Ek oturum 5", "Ek oturum 6"); the Turkish interface shows this translation (`src/renderer/lib/slotLabels.ts`, #76). Clock times are the same in both languages.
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

### Amendment: room preference (11.12.2026)

**Decision.** When rooms are chosen for a course, the rules apply in this order:

1. The **smallest single classroom that fits** the course comes first.
2. ~~Among classrooms that fit equally well (the same capacity), a classroom **already in use** in the schedule is preferred (SR-07).~~ **Superseded by [D-10](#d-10-room-and-day-distribution) (15.12.2026):** among equally fitting rooms, the room used least is preferred.
3. A course is **split only when no single classroom fits**. The split rules above stay unchanged.

**Rationale.** The generator (D3-4) offered the smallest room first, but the engine's scoring (D4-4) preferred any room already in use. A 25-student course could then take a used 40-seat room although a free 30-seat room fitted. Room size now decides first, so large rooms stay free for large courses, and reuse only breaks ties (#49).

**Affected tasks.** D3-4 (candidate order), D4-4 (`scoreCandidate`).

**Date and decider.** 11.12.2026, Demir Cücü (project manager).

---

## D-05: Scheduler timeout

**Decision.** Keep `SCHEDULER_TIMEOUT_MS` at **60 seconds** (`src/main/config.ts`).

**Rationale.** The D4-5 target is under 5 seconds for the sample data. 60 seconds leaves a wide margin for larger inputs and slower machines while still ending a stuck run with a clear `TIMEOUT` message.

**Affected tasks.** D1-4 (worker timeout), D4-5 (performance target), D4-6 (stress tests must stay under the limit or document it).

---

## D-06: Confirmation of SR-04, SR-05 and SR-08

**Decision.** The three requirements are confirmed as written in the SRS, with no change in meaning:

- **SR-04:** Two examinations attended by the same student shall not occupy the same time slot.
- **SR-05:** The same classroom shall not be assigned to overlapping examinations. Under D-04, a split course uses several rooms in one slot, but each room still hosts only one exam per slot.
- **SR-08:** If no schedule satisfies the mandatory restrictions, the application shall report that no valid schedule could be generated, and it must not display an invalid timetable as a successful result. Demo or fictional data must never be shown as a real result.

**Rationale.** The SRS marked these three for confirmation against the final specification. The wording already matches the instructor's description and the architecture; the SR-05 and SR-08 clarifications tie them to D-04 (multi-classroom courses) and to Demo Mode.

**Affected tasks.** D3-1 (SR-04 same-slot check), D3-3 (SR-05 room overlap), D3-6 (conflict report), D4-2 (validate before success), D5-5 and D5-3 (failure display, Demo Mode labelling).

**Date and decider.** 07.12.2026, Demir Cücü (project manager).

---

## D-07: Schedule result carries classrooms and student IDs

**Decision.** Every successful scheduler run result (`SchedulerRunResponse`) includes:

- `classrooms`: every imported classroom with its capacity (`{ classroomId, capacity }`), including rooms that host no exam;
- `studentIds`: every imported student ID, including students without exams.

The fields are also present when a run ends without a schedule (SR-08 report). The main process fills both fields from the worker payload (`DataStore.toWorkerPayload`), so no new IPC channel and no new `DataStore` method is needed.

**Rationale.** `ScheduleDto` alone carries only the assignments. The classroom view must show "students / capacity" (FR-12, SR-03), and the student search must also find students who have no exams (FR-10). Taking both lists from the payload keeps them consistent with the data the engine scheduled.

**Affected tasks.** D1-3 (IPC contract and mapping), D2-3 and D2-4 (`toWorkerPayload` sends all students and classrooms), D5-3 (capacity in the classroom view, #17), D6-1 (student search over all imported students, #19).

**Implementation.** Issue #13, PR #36. The fields are documented in `src/shared/ipcTypes.ts` and filled by `toSchedulerRunResponse` in `src/main/ipc/scheduleMapping.ts`.

**Date and decider.** 07.12.2026, Demir Cücü (project manager and IPC contract owner).

---

## D-08: Product name and app icon

**Decision.** The product is called **Exam Scheduler** everywhere: installer, shortcuts, window titles, About dialog and interface. The app icon is the **calendar symbol of the sidebar** on the app's navy. The university logo is not used as the app icon.

**Rationale.** The package and the documents said "Exam Scheduler", but the interface said "Exam Studio", so users saw two names. The university logo is the only logo in the sidebar and belongs to the university.

**Affected tasks.** D1-5 (installer), D5-1 and D6-2 (interface texts), D6-5 (project page).

**Implementation.** PR #61: `electron-builder.yml`, `resources/icon.svg` and the page titles in `src/renderer`.

**Date and decider.** 11.12.2026, Demir Cücü (project manager).

---

## D-09: Release scope of v1.0.0

**Decision.** v1.0.0 ships **without the exports**: D2-5 (CSV and Excel) and D2-6 (PDF) follow in **v1.1**. Section 8 of the [release test plan](../release-test-plan.md) is optional for v1.0.0.

v1.0.0 still requires:

- D3-6, the conflict report when no valid schedule exists (SR-08, plan step 6.10)
- #23, the seat-map prototype out of the production build
- #17 (real classroom capacity) and #19 (every student can be found), checked in plan steps 6.4 and 6.6
- the large data set of D4-6, needed for section 7 of the plan
- the clean-VM run of the plan (sections 1 to 7 and 9)

**Rationale.** Schedule generation works end to end since #65, but the exports have not started. Every view can already be printed, so a user can keep a copy of the timetable. Waiting for the exports would delay the release test.

**Affected tasks.** D1-6 (release), D2-5 and D2-6 (moved to v1.1), D3-6, D4-6, D5-3 (#17), D6-1 (#19), #23.

**Date and decider.** 11.12.2026, Demir Cücü (project manager).

---

## D-10: Room and day distribution

**Decision.** Below the hard constraints, the scheduler applies these rules in this priority order:

1. **No more rooms than needed:** an exam goes into the smallest single classroom that fits. It is split only when no single classroom fits, into the fewest classrooms with enough combined capacity. Unchanged from D-04.
2. **Balanced days (SR-06):** exams are spread evenly over the days of the period, minimizing the maximum number of exams on any day.
3. **Balanced rooms (SR-07):** among classrooms that fit equally well, the classroom used least so far **on that day** is preferred, then the classroom used least **in the whole period**. Remaining ties are broken by classroom ID, so every run gives the same result.

Rule 3 replaces the tie-break of the D-04 amendment of 11.12.2026 ("prefer a classroom already in use"). Rules 1 of the amendment (smallest fitting room first) and 3 (split only when needed) stay.

**Rationale.** In the sample data every pair of courses shares a student, so each slot holds one exam. "Prefer a classroom already in use" then put all 20 exams into Classroom_01, while nine equal rooms stayed empty. Using only the rooms each exam needs, and spreading the load over the days and the classrooms, gives a fairer timetable and keeps any single room from carrying the whole period. The room size still decides first, so large rooms stay free for large courses.

**Affected tasks.** D4-4 (`rankCandidates`, `scoreCandidate`, `scoreSchedule` in `src/core/engine/scoring.ts`), D3-4 (the candidate order is unchanged), D4-6 (benchmark), the M3 design document.

**Implementation.** `rankCandidates` orders the candidates of a course by: seats, then the growth of the day-load variance, then the exams the classrooms already hold on that day, then in the period, then the classroom ID. `scoreSchedule` adds the exams of the busiest classroom to the day-load variance. The weights `scoringWeights.dayBalance` and `classroomUsage` stay 1. The search, the relaxation and the hard constraints are unchanged.

**Date and decider.** 15.12.2026, Demir Cücü (project manager).
