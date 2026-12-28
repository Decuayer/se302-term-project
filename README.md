<p align="center">
  <img src="resources/icon.svg" alt="Exam Scheduler logo" width="88" />
</p>

<h1 align="center">Exam Scheduler</h1>

<p align="center">
  <strong>Offline desktop application for automated university examination scheduling.</strong><br />
  SE302 Software Engineering · Section 1 · Team 11 · İzmir University of Economics · 2026–2027 Fall
</p>

<p align="center">
  <a href="https://github.com/Decuayer/se302-term-project/releases/latest">
    <img src="https://img.shields.io/github/v/release/Decuayer/se302-term-project?label=release&color=ff6900" alt="Latest Release" />
  </a>
  <a href="https://github.com/Decuayer/se302-term-project/actions/workflows/ci.yml">
    <img src="https://img.shields.io/github/actions/workflow/status/Decuayer/se302-term-project/ci.yml?branch=main&label=CI" alt="CI Status" />
  </a>
  <a href="https://github.com/Decuayer/se302-term-project/actions/workflows/windows-package.yml">
    <img src="https://img.shields.io/github/actions/workflow/status/Decuayer/se302-term-project/windows-package.yml?branch=main&label=Windows%20Package" alt="Windows Package" />
  </a>
  <a href="LICENSE">
    <img src="https://img.shields.io/badge/license-MIT-003460" alt="MIT License" />
  </a>
  <img src="https://img.shields.io/badge/platform-Windows%2010%20%7C%2011%20(x64)-0078D6" alt="Windows 10/11" />
  <img src="https://img.shields.io/badge/i18n-English%20%7C%20T%C3%BCrk%C3%A7e-0f2d52" alt="Bilingual EN/TR" />
  <img src="https://img.shields.io/badge/runtime-100%25%20offline-16a34a" alt="100% Offline" />
</p>

<p align="center">
  <a href="https://github.com/Decuayer/se302-term-project/releases/download/v1.1.1/Exam-Scheduler-Setup-1.1.1.exe"><strong>⬇ Download Installer (v1.1.1)</strong></a>
  &nbsp;·&nbsp;
  <a href="https://github.com/Decuayer/se302-term-project/releases/download/v1.1.1/Exam-Scheduler-1.1.1-portable.exe">Portable .exe</a>
  &nbsp;·&nbsp;
  <a href="wiki/Home.md">Project Wiki</a>
  &nbsp;·&nbsp;
  <a href="CHANGELOG.md">Changelog</a>
  &nbsp;·&nbsp;
  <a href="docs/md/ui-guidelines.md">UI Guidelines</a>
</p>

---

## Overview

**Exam Scheduler** helps university Student Affairs offices import student, course, classroom, and attendance CSV files, generate a hard-constraint-verified exam timetable in a background worker thread, inspect results across four interactive views, and export ready-to-share **Excel (`.xlsx`)**, **CSV**, and **PDF** documents—completely offline with no external database, server, or runtime dependencies.

![Daily Slot Matrix](wiki/images/10-daily.png)

### Key Features

- **Validated Import & In-App Editing:** Drag-and-drop four CSV files with cross-file referential checks, 25 structured localized error/warning codes (with collapsible _Technical details_), and an embedded Post-Import Data Editor with CSV export.
- **Hard-Constraint CSP Engine:** Runs conflict-graph MRV backtracking in a Node.js `worker_threads` background worker with live progress, instant Cancel, automatic exam-period relaxation, and a full post-search audit (`SR-08`—an invalid timetable is never displayed).
- **Configurable Algorithm & Export Settings:** Quick presets, 5-level lexicographic priority ordering, editable slot time labels, optional calendar start dates (with weekend skipping), timeout control, and persistent preferences via `electron-store`.
- **Four Interactive Result Views + Detail Drawer:** Inspect timetables by **Student** (with daily calendar & rule badges), **Course** (with seated student rosters), **Classroom** (with real capacities & occupancy), and **Daily Slot Matrix**, plus cross-linked entity detail drawers and print layouts.
- **Complete Exports:** Export full packages, individual views, or proctor classroom sign-in rosters (with optional signature columns) to **Excel (`.xlsx`)**, **UTF-8 CSV** (configurable `,`/`;` delimiter & BOM), and **PDF**.
- **Guided Onboarding & Offline User Guide:** Skippable first-run 7-step product tour using temporary `DEMO DATA` previews (replayable from Help or `Help > Show Product Tour`) and a 10-section illustrated offline User Guide (`F1`) in **English** and **Turkish**.

---

## Screenshots

| Home & Guided Setup              | Import Data & Validation                  |
| -------------------------------- | ----------------------------------------- |
| ![Home](wiki/images/01-home.png) | ![Import Data](wiki/images/02-import.png) |

| Student Schedules                                 | Classroom Schedules                                   |
| ------------------------------------------------- | ----------------------------------------------------- |
| ![Student Schedules](wiki/images/06-students.png) | ![Classroom Schedules](wiki/images/09-classrooms.png) |

| Algorithm & Export Settings              | Offline Illustrated Help Guide         |
| ---------------------------------------- | -------------------------------------- |
| ![Settings](wiki/images/04-settings.png) | ![Help Guide](wiki/images/13-help.png) |

See all 15 screenshots and step-by-step walkthroughs in [wiki/User-Guide.md](wiki/User-Guide.md).

---

## Scheduling Rules

| ID        | Rule                                                                                           | Enforcement          |
| --------- | ---------------------------------------------------------------------------------------------- | -------------------- |
| **SR-01** | At most **two** exams per student on the same day                                              | Hard (never relaxed) |
| **SR-02** | No exams in **consecutive** slots on the same day for any student                              | Hard (never relaxed) |
| **SR-03** | Seated students never exceed classroom capacity (multi-room split only if no single room fits) | Hard                 |
| **SR-04** | No student assigned to two exams in the same slot                                              | Hard                 |
| **SR-05** | No classroom hosts two exams in the same slot                                                  | Hard                 |
| **SR-06** | Distribute exams evenly across exam days                                                       | Soft (optimized)     |
| **SR-07** | Balance classroom usage and avoid unnecessary rooms                                            | Soft (optimized)     |
| **SR-08** | Never show an invalid timetable; present a structured conflict report instead                  | Mandatory guarantee  |

When no valid schedule exists in the requested period (`5 days × 4 slots` default), the engine may expand the period up to `6 slots/day` and `10 days` (`D-03`, configurable in Settings). Hard student rules (`SR-01`, `SR-02`) are never relaxed.

---

## Install on Windows (End Users)

Download from the **[Releases](https://github.com/Decuayer/se302-term-project/releases/latest)** page (64-bit Windows 10 & 11; no Node.js, database, or administrator rights required):

| File                                | Description                                                                            |
| ----------------------------------- | -------------------------------------------------------------------------------------- |
| `Exam-Scheduler-Setup-1.1.1.exe`    | **Recommended.** One-click per-user NSIS installer with Start Menu & Desktop shortcuts |
| `Exam-Scheduler-1.1.1-portable.exe` | Standalone portable executable (runs without installing)                               |

> **Windows SmartScreen:** Because release binaries are not code-signed for this university project, Windows may show _"Windows protected your PC"_. Select **More info → Run anyway**. Full installation & troubleshooting notes are in [wiki/Installation.md](wiki/Installation.md).

---

## Input File Formats

Sample datasets (`250` students, `20` courses, `10` classrooms × `40` seats) are bundled in [`data/`](data/).

| File                              | Format                                                                               |
| --------------------------------- | ------------------------------------------------------------------------------------ |
| `AllStudents`                     | Heading line, then one student ID per line (`Std_ID_001`)                            |
| `AllCourses`                      | Heading line, then one course code per line (`CourseCode_01`)                        |
| `AllClassroomsAndTheirCapacities` | Heading line, then `Classroom_01;40` (semicolon-separated positive integer capacity) |
| `AllAttendanceLists`              | Two-line blocks: course code followed by `['Std_ID_001', 'Std_ID_002', …]`           |

See [wiki/Input-Files.md](wiki/Input-Files.md) for full format specifications and validation diagnostics.

---

## Dataset

Five synthetic exam timetabling instances, from 20 to 300 courses, are on Kaggle: **[Synthetic University Exam Timetabling Instances](https://www.kaggle.com/datasets/demircc/synthetic-exam-timetabling-instances)** (MIT). They were created with [`scripts/generateDataset.ts`](scripts/generateDataset.ts) (seed 1) and include reference results from the [benchmark](docs/benchmark.md). All students, courses and rooms are artificial.

The [starter notebook](https://www.kaggle.com/code/demircc/exam-timetabling-starter) builds a simple greedy timetable and checks that it is valid.

The Kaggle files are tables for analysis and cannot be imported into the app. To create files in the app's import format, use `npm run dataset:generate`.

---

## Architecture & Tech Stack

| Layer                    | Technology                                                                                                                                           |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| Desktop Shell & IPC      | Electron 45, TypeScript 6 (strict), sandboxed renderer (`contextIsolation: true`, `nodeIntegration: false`)                                          |
| Frontend & Design System | Next.js 16 (Pages Router static export via Nextron 10), React 19, Tailwind CSS 4, Zustand 5                                                          |
| Scheduling & Exports     | Pure TypeScript domain core (`src/core`) in Node.js `worker_threads`, ExcelJS (`.xlsx`), Electron `printToPDF`                                       |
| Testing & Quality        | Vitest (527 unit tests incl. i18n parity & AST no-hardcoded-strings), Playwright for Electron (E2E + installed Windows smoke test), ESLint, Prettier |
| Packaging & CI/CD        | `electron-builder` (NSIS + portable), GitHub Actions (`CI`, `Windows package`, `Release`)                                                            |

```text
src/
├── core/          # Pure TypeScript domain core (models, parser, DataStore, constraints, CSP engine, export)
├── main/          # Electron main process (window, menu, secure IPC handlers, settings store, worker manager)
├── shared/        # Typed IPC contract & DTOs (ipcTypes.ts)
└── renderer/      # Next.js UI (pages, ui/ design system, Onboarding/ProductTour, TR/EN messages & offline guide)
tests/
├── unit/          # Vitest unit suites (core, main, IPC, renderer view models, i18n & route guardrails)
├── e2e/           # Playwright E2E tests (SRS Section 7 acceptance + onboarding tour + Demo Mode)
└── packaging/     # Installed Windows executable smoke test
wiki/              # Multi-page GitHub Wiki source & screenshots
docs/              # SRS, M2/M3 design docs, Mermaid/PNG diagrams, decisions, UI guidelines, benchmarks
```

---

## Development

**Prerequisites:** Node.js `>= 22.12.0` (Node.js 26 recommended; see [`.nvmrc`](.nvmrc)) and Git.

```bash
git clone https://github.com/Decuayer/se302-term-project.git
cd se302-term-project
npm ci
npm run dev
```

| Command                                          | Purpose                                                                              |
| ------------------------------------------------ | ------------------------------------------------------------------------------------ |
| `npm run dev`                                    | Start Next.js renderer + Electron in development mode with hot reload                |
| `npm run format` / `npm run format:check`        | Format / verify code style with Prettier                                             |
| `npm run lint`                                   | Run ESLint across the repository                                                     |
| `npm run typecheck`                              | Type-check `main`/`core`/`shared` and `renderer`                                     |
| `npm test` / `npm run test:coverage`             | Run Vitest unit tests (and `src/core` coverage report)                               |
| `npm run build:nopack`                           | Production build into `app/` without packaging                                       |
| `npm run test:e2e`                               | Run Playwright E2E suite (requires `build:nopack`)                                   |
| `npm run build:win64`                            | Build Windows NSIS installer and portable `.exe` into `dist/`                        |
| `npm run test:packaging`                         | Run installed-app smoke test (`PACKAGED_APP_EXE=...`)                                |
| `npm run docs:screenshots`                       | Regenerate the 16 localized WebP screenshots in `src/renderer/public/guide/{en,tr}/` |
| `npm run dataset:generate` / `npm run benchmark` | Generate synthetic datasets & benchmark solver performance (`docs/benchmark.md`)     |

---

## Documentation & Project Links

- **Project Wiki:** [Home](wiki/Home.md) · [Installation](wiki/Installation.md) · [User Guide](wiki/User-Guide.md) · [Input Files](wiki/Input-Files.md) · [Scheduling Rules](wiki/Scheduling-Rules.md) · [Architecture](wiki/Architecture.md) · [Development](wiki/Development.md) · [Team](wiki/Team.md)
- **Engineering Docs:** [SRS (PDF)](docs/Software_Requirements_Specification.pdf) · [M2 Design Document (PDF)](docs/SE302_DesignDocument_1_11.pdf) · [M3 Design Doc Draft](docs/md/design-document-m3-draft.md) · [Team Decisions (D-01–D-10)](docs/md/decisions.md) · [UI Design Guidelines](docs/md/ui-guidelines.md) · [Benchmarks](docs/benchmark.md) · [Release Test Plan](docs/release-test-plan.md)
- **Diagrams:** [System Architecture](docs/diagram/architecture.png) · [UML Class Overview](docs/diagram/uml.png)
- **Project Management:** [Trello Board](https://trello.com/b/axYHITpF/project-management) · [Task Point System (TPS)](https://docs.google.com/spreadsheets/d/1H4yYPcRJ-ugSMlewxH77ZAid_ZRqYY5ZLseLZJxqoMY/edit?usp=sharing)

---

## Team & Module Ownership

| Member                            | Role                                      | Tasks       | Primary Modules                                                            |
| --------------------------------- | ----------------------------------------- | ----------- | -------------------------------------------------------------------------- |
| **Demir Cücü** (`@Decuayer`)      | Project Manager · Electron Platform & IPC | D1-1 – D1-6 | `src/main/*`, `src/shared/ipcTypes.ts`, packaging & releases               |
| **Mehmet Çağan Karataş**          | Data Parsing & I/O                        | D2-1 – D2-6 | `src/core/parser`, `src/core/store`, `src/core/export`, `exportHandlers`   |
| **Çağrı Taşöz**                   | Constraint Validation                     | D3-1 – D3-6 | `src/core/constraints` (`SR-01`–`SR-08`, `ConflictReport`)                 |
| **Alp Salın**                     | CSP Scheduling Engine                     | D4-1 – D4-6 | `src/core/engine`, `src/core/config`, `scripts/` benchmarks                |
| **Kutluay Aydın** (`@6VE6ABOND6`) | Frontend — Import & Dashboard             | D5-1 – D5-6 | `home`, `import`, `dashboard`, `courses`, `classrooms`, `settings`, `help` |
| **Utku Durmaz** (`@utkudurmazz`)  | Frontend — Matrix & Student · QA          | D6-1 – D6-6 | `students`, `daily`, `DataTable`, `tests/e2e`, `ci.yml`, `wiki/`           |

---

## Contributing, Security & License

- **Contributing:** See [CONTRIBUTING.md](CONTRIBUTING.md) and our [Code of Conduct](CODE_OF_CONDUCT.md).
- **Security:** See [SECURITY.md](SECURITY.md) for offline security guarantees and private vulnerability reporting.
- **License:** Released under the [MIT License](LICENSE). The İzmir University of Economics logo is the property of the university and is used solely for this course project. The license does not cover the logo, the instructor's project description or the four sample CSV files in `data/`; see [NOTICE.md](NOTICE.md).
