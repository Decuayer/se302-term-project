# Exam Scheduler

Automated University Examination Scheduling System — **SE302 Software Engineering, Section 1, Team 11 (2026-2027 Fall)**.

A Windows desktop application for Student Affairs. It imports students, courses, classrooms and attendance lists from files, generates an exam timetable that satisfies the mandatory rules, and presents it per student, per course, per classroom and per day/slot.

> **Status (19.12.2026):** All core scheduling, IPC, CSV/Excel/PDF exports (`D2-5`, `D2-6`), conflict reporting (`D3-6`), Settings, post-import data editor, interactive entity detail drawer, unified UI design system (`docs/md/ui-guidelines.md`), offline illustrated User Guide (`#21`), complete TR/EN localization & error-code diagnostics (`#22`), first-run onboarding tour, and automated unit/E2E/packaging tests are merged on `main` and packaged as **`v0.2.0-rc.3`**. **Remaining for final Milestone 3 sign-off:** manual clean-Windows VM verification pass (`docs/release-test-plan.md`, `D1-6`, `#26`/`#27`).

### Task status

| State            | Tasks                                                                                                                                                                                                                                     |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Done             | D1-1, D1-2, D1-3, D1-4, D1-5 · D2-1, D2-2, D2-3, D2-4, D2-5, D2-6 · D3-1, D3-2, D3-3, D3-4, D3-5, D3-6 · D4-1, D4-2, D4-3, D4-4, D4-5, D4-6 · D5-1, D5-2, D5-3, D5-4, D5-5, D5-6 · D6-1, D6-2, D6-3, D6-4, D6-5, D6-6 · T-0 · UI Overhaul |
| Remaining for M3 | D1-6 manual clean-VM pass (`docs/release-test-plan.md`, `#26`/`#27`); automated Windows installer build & smoke test are green on every PR, push to `main`, and release candidate tag                                                     |

All automated quality gates (`verify`, `verify-windows`, `e2e`, `package`) run on every PR and push to `main`. Demo Mode exists only in development builds (`NODE_ENV=development`), except for the temporary, clearly labelled `DEMO DATA` preview during the guided onboarding tour; the fictional `/seat-map` prototype is absent from production builds (`#23`).

**Documents:** [SRS](docs/Software_Requirements_Specification.pdf) · [project description](docs/md/description.md) · [team decisions](docs/md/decisions.md) · [UI guidelines](docs/md/ui-guidelines.md) · [release test plan](docs/release-test-plan.md) · [architecture diagram](docs/diagram/architecture.png) · [UML class diagram](docs/diagram/uml.png)

---

## Screenshots

| Home & Setup                                    | Dashboard & Export                                        |
| ----------------------------------------------- | --------------------------------------------------------- |
| ![Home](src/renderer/public/guide/en/home.webp) | ![Dashboard](src/renderer/public/guide/en/dashboard.webp) |

| Import Data & Validation                                 | Daily Slot Matrix                                             |
| -------------------------------------------------------- | ------------------------------------------------------------- |
| ![Import Data](src/renderer/public/guide/en/import.webp) | ![Daily Slot Matrix](src/renderer/public/guide/en/daily.webp) |

| Student Schedules                                                | Classroom Schedules                                                  |
| ---------------------------------------------------------------- | -------------------------------------------------------------------- |
| ![Student Schedules](src/renderer/public/guide/en/students.webp) | ![Classroom Schedules](src/renderer/public/guide/en/classrooms.webp) |

| Algorithm & Export Settings                             | Courses & Rosters                                     |
| ------------------------------------------------------- | ----------------------------------------------------- |
| ![Settings](src/renderer/public/guide/en/settings.webp) | ![Courses](src/renderer/public/guide/en/courses.webp) |

---

## Scheduling rules

| ID    | Rule                                                               | Type                 |
| ----- | ------------------------------------------------------------------ | -------------------- |
| SR-01 | A student has at most **two** exams per day                        | Hard (never relaxed) |
| SR-02 | A student never has exams in **consecutive** slots on the same day | Hard (never relaxed) |
| SR-03 | An exam never exceeds the capacity of its classroom                | Hard                 |
| SR-04 | A student never has two exams in the same slot                     | Hard                 |
| SR-05 | A classroom never hosts two exams in the same slot                 | Hard                 |
| SR-06 | Spread exams evenly across days                                    | Soft (optimization)  |
| SR-07 | Avoid unnecessary classroom usage                                  | Soft (optimization)  |
| SR-08 | If no valid schedule exists, report it — never show an invalid one | Behavior             |

When no solution exists, the engine may only enlarge the exam period (more slots per day, then more days). SR-01 and SR-02 are never relaxed.

---

## Tech stack

| Concern         | Technology                                                    |
| --------------- | ------------------------------------------------------------- |
| Desktop shell   | Electron 45 + TypeScript 6                                    |
| UI              | Next.js 16 (Pages Router, static export) via Nextron 10       |
| Styling / state | Tailwind CSS 4, Zustand 5                                     |
| Background work | Node.js `worker_threads` (keeps the UI responsive, NFR-02)    |
| Export          | exceljs (Excel), Electron `printToPDF` (PDF)                  |
| Tests           | Vitest (unit), Playwright for Electron (E2E)                  |
| Packaging       | electron-builder — NSIS one-click installer + portable `.exe` |
| Quality / CI    | ESLint, Prettier, GitHub Actions                              |

The packaged app needs **no** extra software on the user's machine (no Node.js, no database).

---

## Architecture

```
┌──────────────────────── Renderer (Next.js, src/renderer) ────────────────────────┐
│ Dashboard & Help ─ Import Data ─ Views: Daily Slot │ Classroom │ Course │ Student │
└───────────────────────────────┬──────────────────────────────────────────────────┘
                                │ window.api (typed, src/shared/ipcTypes.ts)
┌───────────────────── Security & IPC (src/main/preload.ts) ───────────────────────┐
│ contextBridge · contextIsolation on · nodeIntegration off                        │
│ invoke('scheduler:run') ↔ send('scheduler:progress') ↔ reply                     │
└───────────────────────────────┬──────────────────────────────────────────────────┘
┌──────────────────── Electron main process (src/main) ────────────────────────────┐
│ IPC handlers → CsvParserService + validation → DataStore (in-memory state)       │
│             → SchedulerWorkerManager ──► Worker thread (schedulerWorker.ts)       │
│                                          └─ ExamSchedulerEngine (src/core)        │
│                                             ├─ ConflictGraph (MRV ordering)       │
│                                             ├─ ScheduleConstraintValidator (hard) │
│                                             ├─ relaxation (period growth)         │
│                                             └─ scoring (soft goals)               │
│             ◄── validated Schedule DTO ── ExportService (CSV / Excel / PDF)       │
└──────────────────────────────────────────────────────────────────────────────────┘
```

- **`src/core`** is pure TypeScript with no Electron imports, so it is unit-testable and runs inside the worker thread.
- **`src/shared`** holds types only (plus `NotImplementedError`). Domain classes never cross IPC; plain DTOs do.
- IPC channel names live in `src/main/ipc/channels.ts` because the preload bundle can only include code from `src/main`.

### IPC and worker summary

- **Bridge:** the preload script exposes only the typed functions of `window.api` (`ElectronApi` in `src/shared/ipcTypes.ts`). The renderer runs sandboxed with `contextIsolation` on and `nodeIntegration` off, and every handler checks that the call comes from the app's own window.
- **Invoke channels** (renderer → main, each returns `IpcResult<T> = { ok: true, data } | { ok: false, error: { code, message } }`): `data:import-file`, `data:remove-file`, `data:get-status`, `scheduler:run`, `scheduler:cancel`, `export:schedule`. Error codes such as `INVALID_INPUT`, `NOT_READY`, `BUSY`, `CANCELLED`, `TIMEOUT` and `WORKER_CRASHED` carry a message that can be shown as is (NFR-03).
- **Events** (main → renderer): `scheduler:progress` (throttled to one update per 100 ms, with a final event for every run) and `menu:command` (native menu → page navigation).
- **Scheduling result:** `SchedulerRunResponse` holds the schedule DTO, the relaxation steps, the conflict report, statistics, and the imported `classrooms` (with capacities) and `studentIds`, including rooms and students without exams.
- **Worker thread:** `SchedulerWorkerManager` runs the engine in `worker_threads` so the UI stays responsive (NFR-02). One run at a time; Cancel terminates the worker; a run stops after `SCHEDULER_TIMEOUT_MS` (60 s, decision D-05); a crash or malformed reply becomes a coded error instead of crashing the app.

---

## Folder structure

```
.
├── .github/                  workflows/ci.yml (lint, format, typecheck, test, build) · workflows/windows-package.yml (installer, portable .exe, smoke test) · workflows/release.yml (GitHub Release on v* tags) · PR template · CODEOWNERS
├── data/                     Instructor sample input files (also used as test fixtures)
├── docs/                     SRS (PDF) · diagram/ (architecture.png, uml.png) · md/ (description.md, decisions.md, links.md)
├── resources/                App icon: icon.svg (source), icon.ico and icon.icns (rendered from it)
├── CHANGELOG.md              Changes per version; the source of the release notes
├── wiki/                     Source of the GitHub Wiki / Pages content (D6-5)
├── scripts/                  generateDataset.ts, benchmark.ts (D4-6), releaseNotes.mjs (D1-6)
├── src/
│   ├── shared/               ipcTypes.ts (IPC contract), errors.ts
│   ├── main/                 Electron main process
│   │   ├── main.ts           Entry point
│   │   ├── config.ts         Main-process settings (scheduler timeout)
│   │   ├── preload.ts        contextBridge → window.api
│   │   ├── menu.ts           Native menu, Help, About
│   │   ├── helpers/          createWindow.ts
│   │   ├── ipc/              channels, handlers, validators, sender security, progress throttle, schedule mapping
│   │   └── workers/          workerManager.ts, schedulerWorker.ts
│   ├── core/                 Domain layer (pure TypeScript)
│   │   ├── models/           Student, Course, Classroom, TimeSlot, ExamAssignment, Schedule, ScheduleResult
│   │   ├── parser/           CsvParserService, ParseError, validation
│   │   ├── store/            DataStore
│   │   ├── constraints/      ScheduleConstraintValidator, candidateSlots, ConflictReport
│   │   ├── engine/           ExamSchedulerEngine, ConflictGraph, relaxation, scoring
│   │   ├── export/           ExportService
│   │   └── config/           defaults.ts (T-0 decisions: days, slots, labels, relaxation, multi-room)
│   └── renderer/             Next.js UI
│       ├── pages/            home, dashboard, import, students, courses, classrooms, daily, settings, help
│       ├── components/       Layout, FileStatusCard, DataTable, SlotCard, StudentCalendarCard, view components, …
│       ├── lib/              Pure view-model helpers (course, daily, student schedules)
│       ├── demo/             Demo Mode (development builds only) and its fixtures
│       ├── hooks/            Native menu command routing
│       ├── store/            useAppStore.ts (Zustand), useImportStatus.ts
│       └── content/          messages.ts (TR/EN), userGuide.ts (offline help)
├── tests/
│   ├── unit/                 Vitest suites per module (it.todo for unfinished tasks)
│   ├── e2e/                  Playwright: Electron smoke test, demo navigation; import/run scenarios skipped until D2-4/D4-2
│   ├── packaging/            Smoke test of the installed Windows app (D1-5), not part of the E2E suite
│   ├── fixtures/             Worker fixtures for the worker-manager tests
│   └── helpers/              Sample-data helpers
├── electron-builder.yml  nextron.config.ts  vitest.config.ts  playwright.config.ts  playwright.packaging.config.ts
└── package.json  tsconfig.json  eslint.config.mjs
```

---

## Install on Windows

Two files are built for 64-bit Windows 10 and 11. Neither needs Node.js, a database or administrator rights.

| File                                    | Use                                                                             |
| --------------------------------------- | ------------------------------------------------------------------------------- |
| `Exam-Scheduler-Setup-<version>.exe`    | One-click installer for the current user, with Start menu and desktop shortcuts |
| `Exam-Scheduler-<version>-portable.exe` | Runs without installing                                                         |

- **Where to get them:** the [Releases](https://github.com/Decuayer/se302-term-project/releases) page once a release is published. Until then, open the latest run of the [Windows package](https://github.com/Decuayer/se302-term-project/actions/workflows/windows-package.yml) workflow and download the `windows-package` artifact (GitHub sign-in required).
- **SmartScreen:** the files are not code-signed, so Windows may show "Windows protected your PC". Choose **More info** > **Run anyway**.
- **Uninstall:** Windows Settings > Apps > Exam Scheduler.

---

## Getting started

**Prerequisites:** Node.js 26 (see `.nvmrc`) and Git.

```bash
git clone https://github.com/Decuayer/se302-term-project.git
cd se302-term-project
npm install
npm run dev          # Next.js dev server + Electron with hot reload
```

| Script                                           | What it does                                                                                    |
| ------------------------------------------------ | ----------------------------------------------------------------------------------------------- |
| `npm run dev`                                    | Start the app in development mode                                                               |
| `npm run build`                                  | Production build and installer for the current platform                                         |
| `npm run build:nopack`                           | Production build into `app/` without creating an installer                                      |
| `npm run build:win64`                            | Build the Windows installer and portable `.exe` into `dist/`                                    |
| `npm run typecheck`                              | Type-check main/core/shared and the renderer                                                    |
| `npm run lint`                                   | ESLint                                                                                          |
| `npm run format` / `npm run format:check`        | Prettier (write / check only)                                                                   |
| `npm test` / `npm run test:watch`                | Vitest unit tests (once / watch mode)                                                           |
| `npm run test:coverage`                          | Unit tests with the coverage of `src/core` (D3-5: at least 90% for `src/core/constraints`)      |
| `npm run test:e2e`                               | Playwright E2E tests (run `npm run build:nopack` first; set `DEMO_BASE_URL` for the demo test)  |
| `npm run test:packaging`                         | Smoke test of the installed app (set `PACKAGED_APP_EXE` to its executable)                      |
| `npm run docs:screenshots`                       | Regenerate the 16 localized WebP screenshots in `src/renderer/public/guide/{en,tr}/`            |
| `npm run dataset:generate` / `npm run benchmark` | Generate a synthetic data set / run the engine benchmark (D4-6, results in `docs/benchmark.md`) |

### Building the Windows package

`npm run build:win64` writes both files to `dist/`; run it on Windows. The **Windows package** workflow does the same on every pull request and every push to `main`. It also installs the app silently, checks the installed app (window title, menu, About version, secure bridge, import of the four sample files, a scheduling run) and uninstalls it. The packaging settings are in `electron-builder.yml`; the version comes from `package.json`, and in a release from the tag.

Before opening a pull request, run: `npm run lint && npm run format:check && npm run typecheck && npm test && npm run build:nopack`.

---

## Input files

| File                              | Format                                                                                      |
| --------------------------------- | ------------------------------------------------------------------------------------------- |
| `AllStudents`                     | Heading line, then one student ID per line (`Std_ID_001`)                                   |
| `AllCourses`                      | Heading line, then one course code per line (`CourseCode_01`)                               |
| `AllClassroomsAndTheirCapacities` | Heading line, then `Classroom_01;40` (semicolon separated)                                  |
| `AllAttendanceLists`              | Blocks of a course code line followed by `['Std_ID_001', 'Std_ID_002', …]` and a blank line |

Samples are in `data/` (250 students, 20 courses, 10 classrooms of 40 seats).

---

## Branching workflow

| Branch                                          | Purpose                                                                                |
| ----------------------------------------------- | -------------------------------------------------------------------------------------- |
| `main`                                          | Reviewed and approved code. Only the project manager merges into it; no direct pushes. |
| `feat/<task-id>-<slug>`                         | One branch per task, e.g. `feat/D2-3-attendance-parser`                                |
| `fix/<task-id>-<slug>`                          | Bug fixes linked to a GitHub issue                                                     |
| `test/…`, `docs/…`, `chore/…`, `ci/…`, `perf/…` | Non-feature work                                                                       |

1. Update `main` and create your task branch from it:
   ```bash
   git checkout main
   git pull origin main
   git checkout -b feat/D2-1-students-courses-parser
   ```
2. Implement the task, then run `npm run lint && npm run format:check && npm run typecheck && npm test && npm run build:nopack` and check the app with `npm run dev`. Use `npm run format` to fix formatting.
3. Commit using [Conventional Commits](https://www.conventionalcommits.org/) and include the task ID:
   `feat(parser): parse attendance blocks [D2-3]`
4. Push **only your task branch**: `git push -u origin feat/D2-1-students-courses-parser`.
   Never push to `main`, and never use `--force`, `git reset --hard` or `git rebase`.
5. Open a pull request from your branch into `main` with the task ID in the title, e.g. `[D2-1] Students and courses parser`. Fill in every section of the [pull request template](.github/pull_request_template.md) (task ID and Trello link, summary, changes, how to test, screenshots for UI tasks, checklist). CI must pass.
6. The project manager (Demir Cücü) is requested as reviewer automatically ([CODEOWNERS](.github/CODEOWNERS)), reviews the pull request and merges it with **Create a merge commit**. Squash and rebase merges are not used, so the original commit hashes, and the commit links in the TPS spreadsheet, stay valid. Move the Trello card to **Done** and copy the commit URL into the TPS spreadsheet.
7. For a release, the project manager adds a section for the version to [CHANGELOG.md](CHANGELOG.md), merges it and tags `vX.Y.Z` on `main`. The Release workflow builds and smoke-tests the Windows package with that version and publishes it with the changelog section as release notes. A tag with a hyphen, such as `v1.0.0-rc.1`, becomes a pre-release.

To bring the latest `main` into your branch while working, run `git pull origin main` on your branch. If a merge conflict appears, ask the project manager before resolving it.

### Branch protection on `main`

`main` is protected on GitHub with these rules:

- Changes reach `main` only through a pull request; direct pushes are rejected.
- A pull request needs **1 approving review**. Approvals are dismissed when new commits are pushed.
- The CI check **`verify`** (lint, format check, type-check, unit tests, no-pack build) must pass.
- The branch must be **up to date with `main`** before merging. If GitHub reports it is behind, run `git pull origin main` on your branch and push, or use **Update branch** (merge, not rebase).
- Force pushes to `main` and deleting `main` are blocked.
- Admins are not forced through these rules, so the project manager, as repository admin, can merge their own pull requests after CI passes.

Report every bug as a GitHub Issue (steps to reproduce, expected, actual, output, severity), as required by the course.

---

## Task traceability

Every stub carries a comment in this format, so you can find your work with a search:

```ts
// TODO [D2-3 | Mehmet Çağan Karataş]: <what to implement, inputs/outputs, acceptance criteria, SRS/UML reference>
```

```bash
grep -rn "TODO \[D2-" src tests      # all of one developer's tasks
grep -rn "TODO \[D4-2" src tests     # one task
```

Unimplemented functions throw `NotImplementedError('<task-id>')`. Unit tests are `it.todo(...)` entries named after each acceptance criterion; replace them with real tests as you implement.

---

## Team and module ownership

| Member               | Role                            | Tasks       | Main modules                                                                                                                              |
| -------------------- | ------------------------------- | ----------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Demir Cücü           | Electron Platform & IPC         | D1-1 – D1-6 | `src/main/*`, `src/shared/ipcTypes.ts`, `electron-builder.yml`, `release.yml`                                                             |
| Mehmet Çağan Karataş | Data Parsing & I/O              | D2-1 – D2-6 | `src/core/parser`, `src/core/store`, `src/core/export`, models `Student` `Course` `Classroom`, `ipc/exportHandlers.ts`                    |
| Çağrı Taşöz          | Constraint Validation           | D3-1 – D3-6 | `src/core/constraints`                                                                                                                    |
| Alp Salın            | CSP Engine                      | D4-1 – D4-6 | `src/core/engine`, models `TimeSlot` `ExamAssignment` `Schedule` `ScheduleResult`, `src/core/config`, `scripts/`                          |
| Kutluay Aydın        | Frontend — Import & Dashboard   | D5-1 – D5-6 | `pages/home` `import` `courses` `classrooms` `help`, `Layout`, `FileStatusCard`, `SchedulerProgress`, `Toast`, `useAppStore`, `userGuide` |
| Utku Durmaz          | Frontend — Matrix & Student, QA | D6-1 – D6-6 | `pages/students` `daily`, `DataTable`, `SlotCard`, `StudentCalendarCard`, `tests/e2e`, `ci.yml`                                           |
| Whole team           | Open decisions (SRS Sec. 8)     | T-0         | `src/core/config/defaults.ts`                                                                                                             |

**T-0 decisions (07.12.2026):** 5 days × 4 slots (`09:00–11:00`, `11:30–13:30`, `14:00–16:00`, `16:30–18:30`), relaxation up to 6 slots per day then 10 days, courses split across rooms only when no single room fits, and a 60 s scheduler timeout. See [docs/md/decisions.md](docs/md/decisions.md); the values live in `src/core/config/defaults.ts`.

---

## Project management

- **Task Point System (TPS) spreadsheet** (view-only): [Google Sheets](https://docs.google.com/spreadsheets/d/1H4yYPcRJ-ugSMlewxH77ZAid_ZRqYY5ZLseLZJxqoMY/edit?usp=sharing)
- **Trello board:** [Project Management](https://trello.com/b/axYHITpF/project-management)

---

## Milestones

| Milestone | Deliverable                                              | Due        |
| --------- | -------------------------------------------------------- | ---------- |
| M1        | Requirements document                                    | 15.11.2026 |
| M2        | Design document                                          | 06.12.2026 |
| M3        | Setup file, source ZIP, GitHub Wiki/Release, in-app help | 20.12.2026 |

---

## Image credits

The Izmir University of Economics logo is the property of the university and is used only for this course project.
