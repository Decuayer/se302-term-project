# Design document, Milestone 3: draft of the updated sections

This file holds the corrected text for the final design document ("Design Document for Exam Scheduler", Milestone 2 version `docs/SE302_DesignDocument_1_11.pdf`). It follows the sections of the M2 document. For every section it says whether the M2 text stays, and gives the full new text where it changes, ready to paste.

- **Sources:** the code on `main` after decision D-10 (#79), the figures in `docs/diagram/`, the team decisions D-01 to D-09 in `docs/md/decisions.md`, and the differences listed in the PR #59 description.
- **Open work:** text that depends on work not finished yet is marked **[to be completed: …]**. This concerns the conflict report (D3-6) and the exports (D2-5, D2-6), which follow in v1.1 (D-09).
- **Figures:** the list at the end names the file in `docs/diagram/` to insert for each one.

---

## 1 Introduction

**Change:** the first paragraph and the language sentence. The rest stays.

> Exam Scheduler is a standalone desktop application that helps the Student Affairs office prepare the examination timetable of an exam period. The user imports four text files (students, courses, classrooms with their capacities and the attendance list of every course), the application assigns every course exam to a day, a time slot and one or more classrooms, and the result can be inspected per student, per course, per classroom and per day. A student may never have exams in two consecutive slots, and may never have more than two exams in a day. The application is targeted for Windows desktops, and its interface is available in English and Turkish.

The second paragraph (TypeScript, Electron, Next.js, the worker thread, nothing else to install) and NFR-01 stay unchanged.

---

## 2 Software Architecture

**Change:** the paragraph after Table 1, Figure 1, and the packaging paragraph. The first two paragraphs and Table 1 stay.

Add after Table 1:

> Every call through `window.api` returns an `IpcResult<T>`: either `{ ok: true, data }` or `{ ok: false, error }`, where the error has a code (for example `NOT_READY`, `BUSY`, `TIMEOUT` or `CANCELLED`) and a message. A call therefore never throws in the renderer, and the interface can show every failure as a message. The main process accepts calls only from the application's own window and checks the arguments of every call before it uses them. A file dropped on the Import screen is turned into a path in the preload script with `webUtils.getPathForFile`, because the renderer has no access to file paths; the path is then sent on `data:import-file`.

Replace the description of Figure 1 with:

> As can be seen in Figure 1, the input files are read and checked in the main process. `DataStore` keeps the imported data and builds a plain `WorkerRunPayload` with `toWorkerPayload`, which is posted to the worker thread. The worker rebuilds the model objects, runs `ExamSchedulerEngine` and posts progress messages and the result back. A schedule leaves the worker only after `validateFullSchedule` has found no violation (SR-08); otherwise the answer is a failure with a conflict report. The main process then adds the imported classrooms and student identifiers to the result (`toSchedulerRunResponse`, decision D-07) before it is returned to the renderer.

Replace the packaging paragraph and keep NFR-06 below it:

> The application is packaged with electron-builder for 64-bit Windows 10 and 11, as a one-click installer (`Exam-Scheduler-Setup-<version>.exe`, no administrator rights needed) and as a portable `.exe` that runs without installation. Both carry the product name "Exam Scheduler" everywhere (installer, shortcuts, window title, About dialog) and the calendar symbol of the sidebar as the app icon (decision D-08). The user guide is part of the application and works offline, so no separate PDF manual is installed.
>
> Every change to the main branch is built into the installer on a Windows machine in the continuous integration. The installer is installed silently, a smoke test drives the installed application (window title, version, menus, user guide, importing the four sample files and generating a schedule that is checked against all hard rules), and the application is uninstalled again (task D1-5). Pushing a version tag publishes the installer, the portable file and the release notes as a GitHub release (task D1-6). Before v1.0.0, the release is tested by hand on a clean Windows virtual machine following the release test plan (`docs/release-test-plan.md`).

> **v1.0.0 scope (decision D-09).** v1.0.0 contains schedule generation, the conflict report and the four result views. The exports to CSV, Excel and PDF (D2-5, D2-6) follow in v1.1. **[to be completed: the release test result and the release link once v1.0.0 is published]**

---

## 2.1 Structural Design

### Figure 2 and the domain model

**Change:** Figure 2 and the two paragraphs about the result of scheduling. The paragraph about Student, Course and Classroom stays, with one correction: `registeredCount` is computed, so "is the number of seats its exam needs" becomes "is computed from the distinct enrolled students and is the number of seats its exam needs".

Replace the paragraph "The result of scheduling is a Schedule …" and the paragraph "Besides the assignment list, Schedule keeps two indexes …" with:

> The result of scheduling is a `Schedule`, which holds the size of the exam period (`daysCount`, `slotsPerDay`) and a list of `ExamAssignment` objects. An assignment places one course in one `TimeSlot`, identified by a day index and a slot index, in **one classroom**, and lists the students who sit the exam there. A course is normally held in a single classroom. Only if no classroom is large enough is it split over several classrooms in the same slot (decision D-04). A split course is then stored as **one `ExamAssignment` per classroom**, all with the same course and time slot, each holding the students seated in that room. There is no separate room-allocation class: `ExamAssignment` keeps a single `classroomId`, so the data sent to the renderer and the result views stay the same for split and unsplit courses. Slots are numbered from 0, and two slots are consecutive only when they are on the same day and their indices differ by one.
>
> `Schedule` keeps no indexes. The engine adds an assignment by appending it to `assignments` and removes it again when it backtracks. Every rule check reads the assignment list again on each call, so the checks stay correct after an assignment is undone. `isRoomFree(classroomId, day, slot)` answers whether a classroom is still free in a slot. The four `getExamsBy…` methods return the data needed by the four result views; `getExamsByCourse` returns a list, because a split course has several assignments. `toDto()` converts the schedule to plain objects for the IPC channels, and `scheduleFromDto()` in the main process converts it back.

**Figure 2 changes compared with M2:**
- `ExamAssignment` has `classroomId: string`.
- `RoomAllocation`, `rooms`, `classroomIds` and `getRoomOf()` are removed.
- `Schedule` loses `studentSlots`, `roomOccupancy`, `addAssignment`, `removeAssignment`, `getStudentSlotsOnDay` and `fromDto`.
- `getExamsByCourse(courseId): ExamAssignment[]`.
- `TimeSlot.key()` is removed.

### Figure 3

**No change.** Figure 3 and its text match the code (`DataStore`, `CsvParserService`, `validation`, `ParseError`, the DTOs). Insert the current figure.

### Figure 4 and the constraint classes

**Change:** the paragraph before Figure 4, plus one new paragraph after it.

> The scheduling rules are checked by `ScheduleConstraintValidator` (Figure 4). Each check answers whether an exam may be placed in a given slot of the current partial schedule:
>
> - `checkNoConsecutiveSlots`: no two exams of a student in the same slot (SR-04) or in consecutive slots (SR-02)
> - `checkMaxExamsPerDay`: at most two exams of a student per day (SR-01)
> - `checkRoomCapacity`: the room seats the students (SR-03). It also accepts a list of rooms, for the combined capacity of a split course.
> - `checkRoomAvailable`: the room is free in the slot (SR-05), using `Schedule.isRoomFree`
>
> The module `candidateSlots` uses these checks to list all valid placements of a course, and `ConflictReport` explains to the user why scheduling failed.
>
> A placement is a `CandidateAssignment` with a time slot and a list of `classrooms`. For each slot that every student of the course passes, the generator offers the free classrooms that can seat the whole course, the smallest first. Only if no classroom can hold the course on its own, and all classrooms together can, does it offer one split. It uses as few classrooms as possible: the largest free rooms until the course fits, with the last one replaced by the smallest free room that still seats the rest. If no combination fits, the course has no placement in that slot.
>
> `validateFullSchedule` checks a finished schedule again from the beginning and returns **every** violation. It reuses the four checks above, so the audit and the generator can never disagree. Each course is checked against the schedule **without all of its parts**. An exam therefore never clashes with itself, and the parts of a split course do not count against each other for a student. For the room rule only the part itself is left out, so two parts in the same room in the same slot are still reported. Each part must fit its own room. A violation names the rule, the course, the student or the classroom, and gives a message with the day and slot, for example "s1 has A and B in the same slot (day 1, slot 2)". When two courses clash, both are reported. An empty list means that the schedule is valid.

**Figure 4 changes compared with M2:**
- `CandidateAssignment` has `classrooms: Classroom[]`.
- `allocateRooms()` is removed.
- Add the second `checkRoomCapacity(rooms: Classroom[], studentCount)`.
- `buildConflictReport` stays as designed. **[to be completed: D3-6, the content of the conflict report]**

### Figure 5 and the engine

**Change:** the paragraph before Figure 5, Figure 5 itself, and the paragraph about the configuration.

> The search is performed by `ExamSchedulerEngine` (Figure 5). It builds a `ConflictGraph`, in which two courses are connected when they share at least one student, and orders the courses by the number of conflicts, then by size, then by code. From this order it also estimates the largest group of courses that all share students with each other (`findConflictClique`, a greedy search). `periodCanFit` uses that group to skip a period that cannot hold it. The module `scoring` decides which valid placement is tried first (`rankCandidates`, `scoreCandidate`) and how good a finished schedule is (`scoreSchedule`). The module `relaxation` decides how the exam period is enlarged when no schedule exists. The engine reports progress through the `onProgress` hook and stops when `isCancelled` returns true. It records the course at which the deepest branch of the search got stuck (`blockedCourse`) and the best partial schedule, which are used for the conflict report. Their behaviour is described in Section 2.2.

Replace the configuration paragraph:

> The configurable values of the engine are kept in `src/core/config/defaults.ts`. The default exam period is 5 days with 4 slots (decision D-01), labelled 09:00–11:00, 11:30–13:30, 14:00–16:00 and 16:30–18:30 (D-02); the user can change both numbers before generating. A student may have at most 2 exams a day, and two exams of a student on the same day must be at least 2 slot indices apart; the clock times are not used for this rule (D-02). When the period is enlarged, up to 6 slots per day and 10 days are allowed (D-03). Slots added this way have no clock time and are labelled "Extra slot 5" and "Extra slot 6". The weights of the two soft goals and whether a course may be split over several rooms (D-04) are also set here.

**Figure 5 changes compared with M2:**
- `getLargestClique()` and `passesFeasibilityBound()` are removed.
- The engine has `#periodCanFit()` and `#reportProgress()`.
- The fields are `#relaxationsApplied`, `#orderedCourses`, `#studentsById`, `#conflictClique`, `#backtrackCount`, `#bestDepth`, `#bestAssignments` and `#blockedCourse`; the graph is a local variable.
- `scoring` adds `rankCandidates`.

### Figure 6 and the worker

**Change:** the paragraph before Figure 6, and Figure 6.

> Finally, `SchedulerWorkerManager` in the main process starts the engine in a worker thread (Figure 6). It allows only one run at a time and forwards progress messages. It stops the worker after a cancel request or after a time limit of **60 seconds** (decision D-05; the engine needs well under 5 seconds for the sample data). `run` always resolves with an `IpcResult<WorkerRunResult>`: the worker's result, or one of the errors `BUSY`, `CANCELLED`, `TIMEOUT` or `WORKER_CRASHED`. It never rejects, and the worker is always terminated afterwards. The scheduler handlers turn the worker's result into a `SchedulerRunResponse`. Besides the schedule, the applied relaxation steps, the conflict report, the statistics and an error message, this response carries every imported classroom with its capacity and every imported student identifier (decision D-07). The classroom view needs the capacities, and the student search needs students without exams.

**Figure 6 changes compared with M2:**
- `run(payload, options): Promise<IpcResult<WorkerRunResult>>`.
- `registerSchedulerHandlers(dataStore, workerManager, onScheduleGenerated)`.
- `schedulerWorker` adds `buildModels`, `toRunResponse` and `toWorkerError`.
- New module `scheduleMapping` with `toSchedulerRunResponse` and `scheduleFromDto`.
- `SchedulerRunResponse` with `classrooms` and `studentIds`.

---

## 2.2 Behavioural Design

### Importing the Input Files

**Change:** one sentence at the end. The rest of the text and Figure 7 stay.

> Replacing or removing a file deletes the current schedule, so the displayed result always belongs to the loaded files. After every import the status of all four files is read again, because a new file can change the status of another one (for example, a student missing from the students file makes the attendance list invalid).

### Generating the Exam Schedule

**Change:** the text from "The engine first builds the conflict graph" to Table 2, together with Figures 8 and 9. The first paragraph and the requirements list stay.

> The engine first builds the conflict graph. Then it tries the requested period with a backtracking search (Figure 9). At each step it chooses the unplaced course with the fewest valid placements (minimum remaining values), because such a course is the most likely to fail later; if a course has no placement left, the branch ends at once. The valid placements are those of `generateCandidateSlots` (Section 2.1).
>
> The placements of the chosen course are tried in the following order (`rankCandidates`):
>
> 1. **Room size first:** the placement whose classrooms offer the fewest seats is tried first: the smallest single classroom that fits, or, when no single classroom fits, the fewest classrooms with enough combined capacity. Large rooms thus stay free for large courses (decision D-04).
> 2. **Then the lighter day:** the placement on the day with the fewest exams so far comes first, so the exams are spread evenly over the period and the busiest day holds as few exams as possible (SR-06). Between equally loaded days, the earlier day and slot come first.
> 3. **Then the less used room:** among classrooms that fit equally well in the same slot, the classroom with the fewest exams on that day comes first, then the one with the fewest exams in the whole period, then the lower classroom ID (SR-07). The load is spread over the classrooms instead of filling one room (decision D-10, 15.12.2026).
>
> Both soft goals have a weight of 1. A split course counts once for its day and once for each of its classrooms. When a placement leads to no solution, all of its assignments are removed again, including every part of a split course. A finished schedule is scored by the variance of exams per day plus the number of exams in the busiest classroom (`scoreSchedule`).
>
> If the period has no solution, it is enlarged: first one slot per day is added (up to 6), then one day (up to 10). The two mandatory rules are never relaxed. Before a period is searched, a quick check is made (`periodCanFit`). If ω courses all share students with each other, at most ⌊(S − 1)/2⌋ + 1 of them fit into a day with S slots, so a period of D days can only work if D · (⌊(S − 1)/2⌋ + 1) ≥ ω. Periods that fail this check are skipped without searching. When a schedule is found, `validateFullSchedule` checks it again; only a schedule without any violation is returned. If the limits are reached, the user sees "No valid schedule could be generated" together with the course that blocked the search and the courses that cannot fit. **[to be completed: D3-6, the students and rules listed in the conflict report]**
>
> With the sample data, every one of the 20 courses shares students with every other course, so no two exams can be in the same or in consecutive slots. A 4-slot day can therefore hold only two exams, and the default 5 × 4 period has no solution. The engine skips the periods 5 × 4, 5 × 5, 5 × 6 and 6 × 6 with the quick check and finds a schedule for 7 days and 6 slots without any backtracking, in well under a second (Table 2). Six days hold 3 exams and the last day holds 2, the most even spread possible. Every classroom holds exactly 2 of the 20 exams.

Replace Table 2:

| Slot | Day 1 | Day 2 | Day 3 | Day 4 | Day 5 | Day 6 | Day 7 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 09:00–11:00 | C01 (R01) | C02 (R02) | C03 (R03) | C04 (R04) | C05 (R05) | C06 (R06) | C07 (R07) |
| 14:00–16:00 | C08 (R08) | C09 (R09) | C10 (R10) | C15 (R01) | C20 (R02) | C17 (R03) | C19 (R04) |
| Extra slot 5 | C16 (R06) | C13 (R05) | C18 (R08) | C14 (R09) | C11 (R07) | C12 (R10) | – |

> Table 2: Schedule for the sample data (C01 is CourseCode_01, R01 is Classroom_01; slots 11:30–13:30, 16:30–18:30 and Extra slot 6 are empty).

**Notes for Figures 8 and 9:**
- **Figure 8:** "build ConflictGraph; ω = clique size; L = max exams of one student" becomes "build ConflictGraph; ω = size of the conflict clique", and the "bound passes?" decision is `periodCanFit`. The rest stays.
- **Figure 9:**
  - remove "budget used?", "forward check ok?" and the 200 000-backtrack limit; none of them is implemented
  - "sort by scoreCandidate() ascending" becomes "order by rankCandidates() (seats, lighter day, less used room)"
  - `schedule.addAssignment(candidate)` becomes "append one assignment per classroom"
  - `removeAssignment(courseId)` becomes "remove the course's assignments"
  - "mark course blocked" stays and records `blockedCourse`

**New paragraph after the notes for Figures 8 and 9 (performance, D4-5 and D4-6):**

> The engine schedules the sample data in about 0.05 seconds, far below the target of 5 seconds; a unit test fails if it takes longer. To see how the engine behaves on larger inputs, a generator writes synthetic input files in the same four formats (`npm run dataset:generate`), and a benchmark imports them like the application and runs the engine (`npm run benchmark`, results in `docs/benchmark.md`). Students there take four courses of their own department. With 2000 students and 100 courses, a schedule is found in about 4 to 7 seconds; with 3200 students and 160 courses in about 18 to 30 seconds, depending on the computer, always in the default 5 × 4 period, without backtracking and without any violation. The time grows with about the cube of the number of courses, because at every step the engine re-evaluates every unplaced course to choose the most constrained one. At about 200 courses a run approaches the limit of 60 seconds (decision D-05), and the run is stopped with a clear message instead of blocking the application. Inputs of the size in the project description finish in well under a second.

### Running the Scheduler in the Background

**Change:** the second paragraph and two details of Figures 10 and 11. The first paragraph stays.

> The states of a run are shown in Figure 11. If the user presses Cancel, or the time limit of 60 seconds is reached, or the worker crashes, the main process terminates the worker at once and returns an unsuccessful result with the reason (`CANCELLED`, `TIMEOUT` or `WORKER_CRASHED`), so the application itself never stops. A second run cannot start while one is active (`BUSY`).

**Changes to the figures:**
- **Figure 10:** `run(payload, opts)` returns an `IpcResult<WorkerRunResult>`, and the handlers call `toSchedulerRunResponse` before `setLastSchedule()` (`onScheduleGenerated`).
- **Figure 11:** the engine does not report a separate "optimizing" phase. A found schedule goes from searching directly to completed once the audit passes. The state stays in the type definitions for later use.

### Viewing and Exporting the Schedule

**Change:** the second paragraph.

> The schedule can be printed from the Students and Daily Slots views, or exported directly through `ExportService` (D2-5, D2-6) as CSV files (RFC 4180 with configurable delimiter and UTF-8 BOM), formatted multi-sheet Excel workbooks (`.xlsx` via `exceljs`), or print-ready PDF documents (Electron `printToPDF` in a hidden window). Exports support nine scopes: full schedule package, all courses, single course with seated students per classroom, all classrooms, single classroom attendance/sign-in sheet (with optional signature column), all students, single student timetable, daily matrix, and proctor attendance rosters. Clicking any student, course, or classroom anywhere in the interface opens the interactive Entity Detail Drawer with seat-numbered rosters and cross-entity navigation.

Add to the first paragraph:

> A course split across classrooms appears once per classroom in the Classrooms view, each part with its own number of students.

---

## 3 Graphical User Interface

**Change:** the menu list, the sidebar and design-system paragraphs, the Settings architecture, the offline illustrated User Guide, and the first-run onboarding tour. Figures 12–19 correspond to the live application WebP screenshots bundled under `src/renderer/public/guide/{en,tr}/`.

> The graphical user interface runs inside a single desktop window with a enforced minimum size of `1024×700` (scaling cleanly up to `1920×1080` and wider without horizontal page scrolling or right-hand layout gaps), a native menu bar, a collapsible left sidebar (`260 px` expanded / `72 px` icon-only mode), and a unified content container (`max-width: 1600 px`) on the right. The native menu bar provides:
>
> - File
>   - Import Data (`Ctrl+O`)
>   - Settings (`Ctrl+,`)
>   - Exit
> - View
>   - Actual Size, Zoom In, Zoom Out
>   - Toggle Full Screen
> - Help
>   - User Guide (`F1`)
>   - Show Product Tour
>   - About Exam Scheduler
>
> The About dialog displays the product name, version, course, term, university, and the six team members. In development builds, View also includes Reload and Toggle Developer Tools.
>
> ### Design System & Consistent UI Primitives (`docs/md/ui-guidelines.md`)
>
> Every screen is built on a single token and component system (`src/renderer/styles/globals.css` and `src/renderer/components/ui/`):
>
> - **Tokens:** WCAG AA-verified primary navy (`#003460`), accent orange (`#ff6900`, paired with dark ink `#1a0d00` on filled buttons for 7.2:1 contrast), neutral greys, and semantic success/warning/error/info palettes; a 6-step type scale (`28 / 20 / 17 / 15 / 14 / 12 px`); a 4/8 px spacing scale; unified radii (`16 px` cards, `8 px` controls); and two elevation shadow levels.
> - **Shared primitives:** `PageLayout` (consistent page header, actions slot, and responsive full-width grid), `Card` (`CardHeader`, `CardBody`, `CardFooter`), `Button` / `LinkButton` (`primary`, `secondary`, `ghost`, `danger`), `Tabs` (segmented in-page navigation visually distinct from action buttons), `Modal` (Escape and backdrop close, focus trap, focus restoration), `Alert` (unified inline error/warning/info/success block with collapsible **Technical details** disclosure), `Toast` (bottom-right stack; errors stay until dismissed), `Badge`, `EmptyState`, `FormField` / `Input` / `Select` / `Checkbox`, and `DataTable` (column sorting, instant search, pagination, text-left/number-right alignment, sticky header, and card-contained horizontal scroll).
> - **Plain user-facing wording:** Internal project reference codes (task IDs, decision IDs, requirement IDs, issue numbers) are removed from buttons, headings, banners, and error summaries; they appear solely as small muted reference tags inside the Help page's Glossary.
>
> ### Navigation, Views & Settings
>
> The sidebar contains Home, Import Data, Students, Courses, Classrooms, Daily Slots, Settings, and Help. Result views unlock once a schedule exists. On Import Data, an embedded Post-Import Data Editor allows editing imported students, courses, classroom capacities, and enrollments in place with automatic referential integrity and CSV export. The Dashboard, opened from Home, shows input readiness, the latest scheduling result (including automatic period adjustments or the `D3-6` conflict report), and scoped CSV/Excel/PDF exports.
>
> The **Settings** page separates navigation from persistence actions: a top segmented `Tabs` control switches between *Algorithm & Priorities*, *Exam Period & Extension*, and *System & Export*, while an opaque sticky footer bar displays the save status (*All changes saved* / *Unsaved changes*), a ghost *Reset to defaults* button (guarded by a confirmation `Modal`), and the primary *Save settings* button (disabled when nothing has changed). Every numeric and configuration input provides a label, helper text, and an explicit unit (`days`, `slots`, `seconds`, `weight`, `rows`).
>
> ### Bilingual Localization & Error Diagnostics (`#22`)
>
> Every user-facing string across all pages, components, tooltips, placeholders, aria labels, empty states, and dialogs is centralized in `src/renderer/content/messages.ts` in both Turkish (`tr`, standardized on `sınav`, `oturum`, `derslik`) and English (`en`), guarded by automated TR/EN key-parity and TypeScript AST no-hardcoded-strings unit tests. Every `IpcErrorCode` (11 codes) and `ImportIssueCode` (25 stable parser/validation codes with parameters such as filename, line number, and offending value) is mapped to a localized TR/EN message, while raw English backend diagnostics appear only inside the `Alert`'s collapsible *Technical details* disclosure. Failed runs link directly to the Dashboard conflict report.
>
> ### Offline Illustrated User Guide (`D5-6`, `#21`)
>
> Reachable from the sidebar and `Help > User Guide` (`F1`), the Help screen is a complete 10-section offline guide with a sticky side-navigation Table of Contents: Getting Started, Preparing Input Files (with styled CSV code blocks for all four formats and acceptance/rejection rules), Generating a Schedule, Reading the Result Views, Settings, Exporting Schedules, Rules and Terms (plain-language Glossary with muted specification references), Troubleshooting (every error message and recovery step), Frequently Asked Questions (10 items), and About & Keyboard Shortcuts. Tabular references use styled tables, and each walkthrough section embeds optimized localized WebP screenshots (`src/renderer/public/guide/{en,tr}/*.webp`, regenerated via `npm run docs:screenshots`).
>
> ### First-Run Onboarding Product Tour & Demo Mode
>
> On first launch, a skippable welcome `Modal` offers a 7-step guided tour with spotlight highlights and viewport-clamped popovers covering the sidebar, Import Data cards, Generate Schedule, Student/Course views, Daily Slots/Classrooms views, Settings, and Help. During the tour, Exam Scheduler activates a temporary, clearly labelled `DEMO DATA` preview so result views display a realistic 20-exam timetable without touching or overwriting real user data; finishing, skipping, or pressing `Escape` leaves Demo Mode, restores the previous state, and persists completion locally. Users can replay the tour anytime via the Help page (*Show the tour again*) or `Help > Show Product Tour`.
>
> Outside the tour, the manual Demo Mode switcher (`Real Mode` / `Demo Mode`, with *Load sample timetable* available on all four result pages) exists only in development builds (`NODE_ENV=development`). The M2 `/seat-map` prototype with fictional data has been removed from production navigation and builds (`#23`).

---

## Team decisions to mention

A short paragraph or appendix in the final document can list the decisions that fix the open items of the SRS. Full text: `docs/md/decisions.md`.

| ID | Decision |
| --- | --- |
| D-01 | Default period 5 days × 4 slots. The sample data needs 7 × 6, which the engine reaches by relaxation. |
| D-02 | Slot labels 09:00–11:00, 11:30–13:30, 14:00–16:00, 16:30–18:30. Added slots are "Extra slot 5" and "Extra slot 6" (TR: "Ek oturum 5", "Ek oturum 6"). Rule 1 uses slot indexes, not clock times. |
| D-03 | Relaxation up to 6 slots per day, then up to 10 days. The mandatory rules are never relaxed. |
| D-04 | A course is split over several classrooms in one slot only when no single classroom fits. One `ExamAssignment` per classroom. Room preference: smallest fitting room first; the tie-break is now D-10. |
| D-05 | A scheduling run stops after 60 seconds. |
| D-06 | SR-04, SR-05 and SR-08 confirmed as written in the SRS. |
| D-07 | The run result carries every imported classroom with its capacity and every imported student ID. |
| D-08 | Product name "Exam Scheduler" everywhere; app icon is the sidebar's calendar symbol. |
| D-09 | v1.0.0 without the exports, which follow in v1.1. |
| D-10 | Room and day distribution: smallest fitting room, then balanced days (SR-06), then balanced rooms (SR-07): the room used least on that day, then in the period, then by ID. Replaces "prefer a room already in use". |

---

## Figures

| Figure | Content | File to insert | State |
| --- | --- | --- | --- |
| 1 | Component diagram | `docs/diagram/architecture.png` | Current (since #65) |
| 2 | Domain model | `docs/diagram/uml-domain.png` | Current |
| 3 | Parser, validation, DataStore | `docs/diagram/uml-parser.png` | Current |
| 4 | Constraint classes | `docs/diagram/uml-constraints.png` | Current (`classrooms`, audit done). `buildConflictReport` is marked «stub D3-6». **[to be re-rendered after D3-6]** |
| 5 | Scheduling engine | `docs/diagram/uml-engine.png` | Current (`blockedCourse`, `rankCandidates`, #68) |
| 6 | Worker classes | `docs/diagram/uml-worker.png` | Current |
| (optional) | Overview of all classes | `docs/diagram/uml.png` | Current |
| 7 | Import sequence | Keep the M2 figure | Matches the code |
| 8 | Activity diagram of `generateSchedule` | Keep the M2 figure with the changes above | No file in `docs/diagram/` |
| 9 | Activity diagram of `backtrackSolver` | Redraw with the changes above | No file in `docs/diagram/` |
| 10 | Run sequence | Keep the M2 figure with the changes above | No file in `docs/diagram/` |
| 11 | Run state machine | Keep the M2 figure; "optimizing" is not reported | No file in `docs/diagram/` |
| 12 | Home & Guided Setup | `src/renderer/public/guide/en/home.webp` | Current (regenerated via `npm run docs:screenshots`) |
| 13 | Dashboard & Scoped Exports | `src/renderer/public/guide/en/dashboard.webp` | Current |
| 14 | Import Data & Validation | `src/renderer/public/guide/en/import.webp` | Current |
| 15 | Student Schedules | `src/renderer/public/guide/en/students.webp` | Current |
| 16 | Course Schedules | `src/renderer/public/guide/en/courses.webp` | Current |
| 17 | Classroom Schedules & Capacities | `src/renderer/public/guide/en/classrooms.webp` | Current |
| 18 | Daily Slot Matrix | `src/renderer/public/guide/en/daily.webp` | Current |
| 19 | Algorithm, Period & Export Settings | `src/renderer/public/guide/en/settings.webp` | Current |

**Rendering:** each `.mmd` file in `docs/diagram/` gives its render command in the first lines, for example `npx -y @mermaid-js/mermaid-cli -i uml-engine.mmd -o uml-engine.png -b white`.
