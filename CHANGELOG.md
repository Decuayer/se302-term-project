# Changelog

All notable changes to Exam Scheduler, grouped by feature. Numbers refer to pull requests. The [Release workflow](.github/workflows/release.yml) publishes the section of the tagged version as the release notes.

## [1.1.1] - 2026-12-20

> **Installer QA Bug-Fix Release.** Fixes five issues uncovered during end-to-end Windows installer QA testing: stronger CSP feasibility pre-checks preventing 60-second timeouts, Dashboard failure/timeout reporting, excluding zero-student courses from the timetable, `.txt` file chooser support, and Turkish `İ`/`I`/`ı` case-insensitive search across all views.

### Download

| File                                | Use                                                 |
| ----------------------------------- | --------------------------------------------------- |
| `Exam-Scheduler-Setup-1.1.1.exe`    | One-click installer, no administrator rights needed |
| `Exam-Scheduler-1.1.1-portable.exe` | Runs without installing                             |

For 64-bit Windows 10 and 11. No other software (no Node.js, no database) is needed. The files are not code-signed: if Windows shows "Windows protected your PC", choose **More info** > **Run anyway**.

### Fixed

- **CSP Feasibility Pre-Check (`SR-01`, `SR-03`, `SR-05`):** Extended `ExamSchedulerEngine.periodCanFit()` with sound necessary bounds for the per-student daily exam limit (`maxExamsPerStudentPerDay`), unseatable courses, total classroom × slot capacity, total seat capacity, and per-size single-room capacity thresholds. Impossible exam periods are now skipped immediately instead of exhausting backtracking and hitting the 60-second timeout, and `ConflictReport` reports the exact blocking rule (`SR-01`, `SR-02`, or `SR-03/SR-05`).
- **Dashboard Failure & Timeout Reporting:** Persisted worker/IPC scheduling failures (`TIMEOUT`, `CANCELLED`, `WORKER_CRASHED`, `ENGINE_ERROR`, `INTERNAL_ERROR`) in `useAppStore.lastRunError` and displayed localized status badges and error details on the Dashboard instead of falling back to `"No scheduling run yet."`.
- **Zero-Student Courses Excluded from Scheduling:** Courses with no enrolled students (flagged with `EMPTY_COURSES_WARNING` as needing no exam) are now skipped by `ExamSchedulerEngine` so they never occupy classrooms or appear on the timetable with 0 students.
- **Native File Chooser `.txt` Support:** Updated `FileStatusCard` `<input type="file">` from `accept=".csv"` to `accept=".csv,.txt"` (matching `ACCEPTED_EXTENSIONS` in the parser) so `.txt` files can be selected directly via the file picker dialog as well as drag-and-drop.
- **Turkish `İ`/`I`/`ı` Case-Insensitive Search:** Added a shared `matchesSearch` helper (`src/renderer/lib/textSearch.ts`) using NFC normalization plus Turkish-locale and combining-dot-stripped (`U+0307`) folding across all search inputs (Students, Courses, DataTable, EntityDetailDrawer, and DataEditorPanel), fixing queries such as `"İZMİRLİ"` and `"ŞİMŞEK"` while preserving ASCII identifier matching (`"Std_ID_001"` / `"std_id"`).

## [1.1.0] - 2026-12-19

> **UI/UX Overhaul, First-Run Onboarding, Complete Bilingual Diagnostics & Multi-Page Wiki.** Builds directly on `v1.0.0` (following Semantic Versioning 2.0.0) with a unified WCAG AA design system, responsive `1024×700`–`1920×1080+` layout, separated Settings navigation and persistence bar, an illustrated 10-section offline User Guide, complete TR/EN localization with 25 structured import issue codes, a skippable 7-step first-run product tour, a multi-page Project Wiki, and full open-source repository documentation.

### Download

| File                                | Use                                                 |
| ----------------------------------- | --------------------------------------------------- |
| `Exam-Scheduler-Setup-1.1.0.exe`    | One-click installer, no administrator rights needed |
| `Exam-Scheduler-1.1.0-portable.exe` | Runs without installing                             |

For 64-bit Windows 10 and 11. No other software (no Node.js, no database) is needed. The files are not code-signed: if Windows shows "Windows protected your PC", choose **More info** > **Run anyway**.

### Added

- **Unified WCAG AA Design System (#89):** Shared token system (navy primary, orange accent with high-contrast dark ink, neutral greys, semantic states, 6-step type scale, 4/8 px spacing, `16 px` card / `8 px` control radii) and reusable UI primitives (`PageLayout`, `Card`, `Button`, `Tabs`, `Modal`, `Alert`, `Badge`, `FormField`, upgraded `DataTable`, `Toast`, `EmptyState`), documented in `docs/md/ui-guidelines.md`.
- **First-Run 7-Step Product Onboarding Tour (#92):** Skippable welcome modal and viewport-clamped spotlight tour highlighting the sidebar, Import Data cards, schedule generator, result views, Settings, and Help using clearly labelled temporary `DEMO DATA` previews without touching real user data. Persisted locally and replayable from the Help page (_Show the tour again_) or `Help > Show Product Tour`.
- **Illustrated 10-Section Offline Help Guide (#90, #21):** Rebuilt Help with a sticky side-navigation Table of Contents, styled CSV format examples, plain-language Glossary (with muted spec references), Troubleshooting table, 10 FAQs, Keyboard Shortcuts, and 16 localized WebP screenshots (`npm run docs:screenshots`).
- **Structured Import & IPC Error Codes (#91, #22):** Added 25 stable `ImportIssueCode` values with parameters alongside all 11 `IpcErrorCode` mappings; raw English diagnostics appear only inside collapsible _Technical details_ disclosures.
- **Automated i18n, Classroom & Production Guardrails (#91, #94, #17, #18, #23):** Added TR/EN key-parity tests (`i18nParity.test.ts`), a TypeScript AST no-hardcoded-strings check (`noHardcodedStrings.test.ts`), pure classroom capacity helpers (`classroomSchedule.test.ts`), full Import reject → replace → accept → remove E2E verification, and a `/seat-map` production guard (`noSeatMapRoute.test.ts`).
- **Multi-Page Project Wiki & Repository Standards (#93, D6-5):** Added 10 wiki pages with 15 up-to-date screenshots and Mermaid/UML diagrams in `wiki/`, plus `LICENSE` (MIT), `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`, `SECURITY.md`, GitHub YAML issue forms, and Dependabot configuration.

### Changed

- **Settings Architecture (#90):** Separated in-page navigation (segmented `Tabs`) from persistence actions (opaque sticky footer bar with save status, confirmation-guarded _Reset to defaults_ modal, and dirty-aware _Save settings_ button), and added labels, helper text, and units to every input.
- **Responsive Shell & Collapsible Sidebar (#89):** Enforced a `1024×700` minimum desktop window size, added an icon-only collapsible sidebar (`260 px` / `72 px`), removed internal project codes from user-facing UI, and eliminated right-hand layout gaps across Home, Students, Settings, and Help.
- **Complete TR/EN Localization (#91):** Centralized every renderer string in `src/renderer/content/messages.ts` and standardized Turkish terminology (`sınav`, `oturum`, `derslik`).
- **Demo Mode Parity (#94):** Added _Load sample timetable_ support to Courses and Classrooms (matching Students and Daily Slots).

### Fixed

- Fixed Settings Reset modal duplicate description text and improved `1024 px` Classroom card grid wrapping (#94).
- Fixed sidebar brand truncation next to the collapse toggle and sticky Settings footer backdrop opacity (#90).
- Corrected wiki screenshots, release links, onboarding documentation, and exact parser error descriptions (#93).

## [1.0.0] - 2026-12-18

> **First production release (Milestone 3).** Exam Scheduler is now feature-complete for Student Affairs: import and validate the four university input files (or edit them directly in-app), configure scheduling priorities and period rules, generate a hard-constraint-verified exam timetable in a background worker, inspect it across all four views with search, sorting, pagination and detail drawers, and export complete or scoped schedules to CSV, Excel (`.xlsx`) and PDF.

### Download

| File                                | Use                                                 |
| ----------------------------------- | --------------------------------------------------- |
| `Exam-Scheduler-Setup-1.0.0.exe`    | One-click installer, no administrator rights needed |
| `Exam-Scheduler-1.0.0-portable.exe` | Runs without installing                             |

For 64-bit Windows 10 and 11. No other software (no Node.js, no database) is needed. The files are not code-signed: if Windows shows "Windows protected your PC", choose **More info** > **Run anyway**.

### New since 0.2.0-rc.2

- **Conflict report on unsolvable schedules (D3-6, SR-08):** When no valid timetable exists even after period relaxation, the app now builds a structured conflict report naming the blocked courses, affected students, and the exact mandatory rules (`SR-01`–`SR-05`) that prevented placement — and never displays an invalid schedule (#83).
- **Full & scoped exports to CSV, Excel and PDF (D2-5, D2-6):** Export the complete schedule or any focused view (Courses, Classrooms, Students, Daily Slots, single entity, or classroom proctor attendance rosters with seat numbers and optional signature columns) to UTF-8 CSV (configurable `,` / `;` delimiter and BOM), styled multi-sheet Excel workbooks (`.xlsx`), and print-ready PDF reports with a daily slot matrix (#82, #85, #86).
- **Configurable Algorithm & System Settings:** Dedicated Settings page with quick presets (_Balanced_, _Minimize Classrooms_, _Day Balance First_, _Chronological Packing_), lexicographic priority ordering, room strategy, course ordering, slot preference, multi-room toggle, period & relaxation bounds, optional calendar start date (with weekend skipping), institution/term branding, timeout control, and persistent storage with one-click reset to T-0 / D-10 defaults (#82).
- **Post-Import Data Editor:** Inspect and edit students, courses, classrooms and enrollments directly inside the app with referential integrity checks, plus one-click export of edited datasets back to standard CSV files (#82).
- **Interactive Entity Detail Drawers & Real Classroom Capacities (D5-3, #17):** Classroom cards and tables now display real capacities and occupancy percentages (`students / capacity`), including rooms with zero exams. Selecting a course, classroom, or student opens a detailed side drawer (#82).
- **Balanced Room & Day Distribution (D4-4, D-10):** Updated soft-goal ranking balances exam load evenly across both days (`SR-06`) and equally fitting classrooms (`SR-07`), while keeping smallest-fitting-room selection (`D-04`) first (#79).
- **DataTable Sorting, Instant Search & Pagination (D6-4):** All schedule tables support column sorting, instant filtering and configurable pagination (#80).
- **Complete Student Search (D6-1, #19):** Every imported student — including students with no registered exams — is searchable in the Students view and shows a clear "no exams" state when applicable (#71).
- **Flexible Attendance Parsing (D2-3, #51):** Attendance lists now accept semicolon (`;`) and whitespace separators in addition to commas (#81).
- **Offline Help Guide, FAQ & Project Wiki (D5-6, D6-5):** Expanded offline in-app User Guide with table of contents and FAQ, plus updated GitHub Wiki documentation (#83).

### Improvements & Bug Fixes

- **Turkish error localization (D5-5, #22):** Backend, IPC and validation error messages are now properly localized in the Turkish interface (#83).
- **Unused slot labels (D6-2, #52):** Daily matrix and result views consistently display `D-02` slot time labels (and localized `Ek oturum n` / `Extra slot n` labels) even for slots without exams (#76).
- **Seat-map prototype removed (#23):** Removed the unused fictional seat-map prototype page and assets from production builds (#83).
- **Live QA UI fixes:** Refined progress reporting, toast notifications, classroom view layout and daily schedule rendering (#83).

### Performance & Quality

- **Sample-data performance guarantee (D4-5):** Verified by automated test that the 20-course instructor sample solves in well under 5 seconds (~20–40 ms) with 0 hard-constraint violations (#75).
- **Synthetic dataset generator & benchmark suite (D4-6):** Added `npm run dataset:generate` and `npm run benchmark` with stress tests up to 160 courses under the 60 s timeout (`D-05`) and documented results in `docs/benchmark.md` (#74, #77).
- **End-to-end Playwright tests in CI (D6-6, #25):** Automated E2E tests covering SRS Section 7 run on every PR and push to `main` alongside `verify` (Linux), `verify-windows` (Windows) and the installed Windows package smoke test (#78).

### Under the hood

- Updated Milestone 3 design document draft, architecture/UML diagrams and README status to reflect the completed system (#70, #77, #83).

## [0.2.0-rc.2] - 2026-12-11

> **Release candidate for testing. Exam Scheduler now generates real exam timetables.** Import the four files and choose **Generate Schedule**: the app places every exam, checks the timetable against every mandatory rule, and shows it only if no rule is broken. With the sample files you get 20 exams in 7 days with 6 slots per day. The app is not finished yet; see "Known limitations".

### Download

| File                                     | Use                                                 |
| ---------------------------------------- | --------------------------------------------------- |
| `Exam-Scheduler-Setup-0.2.0-rc.2.exe`    | One-click installer, no administrator rights needed |
| `Exam-Scheduler-0.2.0-rc.2-portable.exe` | Runs without installing                             |

For 64-bit Windows 10 and 11. No other software is needed. The files are not code-signed: if Windows shows "Windows protected your PC", choose **More info** > **Run anyway**.

### New since 0.2.0-rc.1

- **Schedule generation works:** the app finds a day, a time slot and a classroom for every exam, extends the exam period if needed and says so (#64, #65, #66).
- **Every timetable is checked before it is shown:** at most two exams per student per day, no exams in the same or consecutive slots, no classroom over capacity or used twice in a slot (#65).
- **Large courses are split:** a course that no single classroom can hold is spread over as few classrooms as possible in the same slot (#64).
- **Room choice:** the smallest classroom that fits is used first. A classroom already in use is preferred only between classrooms of the same size (#67, #68).
- **The result views work with real timetables:** student calendar, course list, classroom timetable and daily slot matrix.

### Known limitations

- **No explanation when no timetable exists yet (D3-6):** the app stops with "not available yet (task D3-6)" instead of naming the courses and students that block it. It never shows an invalid timetable.
- **Classroom view:** it shows "Capacity unavailable" instead of the room's capacity (#17).
- **Student search:** students without exams can't be found (#19).
- **Seat-map prototype:** a page with fictional data is still in this build, but no menu or link leads to it (#23).
- **Export to CSV, Excel and PDF:** planned for version 1.1 (D2-5, D2-6). The student timetable and the daily matrix can be printed.
- **Error messages:** some are in English in the Turkish interface (#22).
- **Testing:** the app was tested automatically on a Windows build machine, including generating a timetable. The manual test on a clean Windows machine is still to be done.

### Under the hood

- Coverage of the scheduling rules is over 90%, and the installed app's smoke test checks the generated timetable against every rule (#65).
- Team decisions on the room preference and the release scope (D-04 amendment, D-09, #67).

## [0.2.0-rc.1] - 2026-12-11

> **Release candidate for testing. Schedule generation is not available yet.** You can install the app and import your files, but **Generate Schedule** stops with "The scheduling engine is not available yet (task D3-4)". Candidate generation (D3-4) and the final validation of a schedule (D3-5) are still in development. The app never shows an unvalidated timetable.

### Download

| File                                     | Use                                                 |
| ---------------------------------------- | --------------------------------------------------- |
| `Exam-Scheduler-Setup-0.2.0-rc.1.exe`    | One-click installer, no administrator rights needed |
| `Exam-Scheduler-0.2.0-rc.1-portable.exe` | Runs without installing                             |

For 64-bit Windows 10 and 11. No other software is needed. The files are not code-signed: if Windows shows "Windows protected your PC", choose **More info** > **Run anyway**.

### What works

- **Import:** choose or drop the four input files, replace or remove them, and see the record count or a readable error with the line number for each file (#7, #10, #11, #48, #54).
- **Input checks:** wrong file types, empty files, files on the wrong card, and unknown courses or students in the attendance lists are rejected (#54).
- **App:** Turkish and English interface, native File / View / Help menu, About dialog and an offline user guide (#1, #5, #11).
- **Windows package:** installer and portable version with the app's own icon and the name "Exam Scheduler" in every place (#61).

### In this build, but not usable until schedules can be generated

- **Scheduling engine:** conflict graph, backtracking search, extension of the exam period and soft goals (#43, #44, #45, #46), running in a background thread with progress, cancel and a 60 s limit (#9, #11).
- **Scheduling rules:** no exams in consecutive slots (#34), at most two exams per student per day (#57), classroom capacity and no double booking (#58).
- **Result views:** student calendar, course list, classroom timetable and daily slot matrix (#2, #3, #11, #47, #56).

### Known limitations

- Schedules can't be generated (D3-4, D3-5), and there is no conflict report yet (D3-6).
- Export to CSV, Excel and PDF is not available yet (D2-5, D2-6).
- Some error messages are in English in the Turkish interface (#22).
- The app was tested automatically on a Windows build machine. The manual test on a clean Windows machine is still to be done.

### Under the hood

- The interface runs sandboxed and reaches the main process only through a fixed, checked set of functions (#4, #8, #36).
- Team decisions on the exam period, slot times, relaxation limits, multi-room courses and the time limit (#35, #40, #53).
- Checks on Linux and Windows for every change (#39, #41), and a smoke test of the installed app before every release (#61).
