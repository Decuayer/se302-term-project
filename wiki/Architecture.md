# Architecture

Exam Scheduler is an **Electron** desktop application written in **TypeScript**. It is split into four layers, each in its own folder, so the scheduling logic can be tested without a window and the interface never touches the file system directly.

| Layer       | Folder         | Runs in                 | Responsibility                                                                         |
| ----------- | -------------- | ----------------------- | -------------------------------------------------------------------------------------- |
| Domain core | `src/core`     | Main process and worker | Models, parsing and validation, hard-constraint checks, the scheduling engine, exports |
| Platform    | `src/main`     | Electron main process   | Window and menu, secure IPC handlers, data store, settings, the scheduler worker       |
| Contract    | `src/shared`   | Both sides              | Typed IPC channels and the DTOs that cross them (`ipcTypes.ts`)                        |
| Interface   | `src/renderer` | Sandboxed renderer      | Next.js pages, components and the Zustand store                                        |

## System architecture

![System architecture](https://raw.githubusercontent.com/Decuayer/se302-term-project/main/docs/diagram/architecture.png)

## Processes and data flow

```mermaid
sequenceDiagram
    autonumber
    actor U as User
    participant R as Renderer (Next.js)
    participant P as Preload (window.api)
    participant M as Main process
    participant W as Worker thread
    U->>R: Drop the four CSV files
    R->>P: importFile(category, path)
    P->>M: data:import-file
    M->>M: CsvParserService + cross-file validation → DataStore
    M-->>R: file status (Accepted / issues)
    U->>R: Generate Schedule (days × slots)
    R->>P: runScheduler(request)
    P->>M: scheduler:run
    M->>W: worker payload (models + settings)
    loop while searching
        W-->>M: progress (phase, placed courses)
        M-->>R: scheduler:progress
    end
    W->>W: conflict graph → MRV backtracking → relaxation → full audit
    W-->>M: schedule or conflict report
    M-->>R: SchedulerRunResponse (schedule, classrooms, studentIds)
    R->>U: Dashboard and the four views
```

- **Renderer.** A Next.js app (static export through Nextron) in a sandboxed window (`1024 × 700` minimum size) with context isolation and a unified WCAG AA design system ([`docs/md/ui-guidelines.md`](https://github.com/Decuayer/se302-term-project/blob/main/docs/md/ui-guidelines.md)). It reaches the main process only through `window.api`.
- **Preload.** Exposes a small, typed API with `contextBridge`. Every call returns an `IpcResult<T>` (success with data, or an error code with a message).
- **Main process.** Checks the sender and every argument of each IPC call, keeps the imported data in memory (`DataStore`), stores Settings in `settings.json`, and owns the native menu.
- **Worker thread.** `SchedulerWorkerManager` runs one scheduling job at a time in a `worker_threads` worker, forwards throttled progress, supports **Cancel**, and stops a run after the time limit (60 s by default). The window stays responsive throughout (NFR-02).

### IPC channels

| Channel                                                          | Purpose                                          |
| ---------------------------------------------------------------- | ------------------------------------------------ |
| `data:import-file`, `data:remove-file`, `data:get-status`        | Import, remove and inspect the four input files  |
| `data:get-dataset`, `data:mutate-dataset`, `data:export-dataset` | Post-import data editor and _Export Edited CSVs_ |
| `settings:get`, `settings:save`, `settings:reset`                | Persistent Settings                              |
| `scheduler:run`, `scheduler:cancel`                              | Start and cancel a scheduling run                |
| `export:schedule`, `export:detailed`                             | CSV, Excel and PDF exports                       |
| `scheduler:progress`, `menu:command`                             | Events from main to renderer                     |

## UML diagrams

### Class overview

![UML class overview](https://raw.githubusercontent.com/Decuayer/se302-term-project/main/docs/diagram/uml.png)

### Domain model

`Student`, `Course`, `Classroom`, `TimeSlot`, `ExamAssignment`, `Schedule` and `ScheduleResult`. A course split over several rooms is stored as one `ExamAssignment` per classroom (D-04).

![Domain model](https://raw.githubusercontent.com/Decuayer/se302-term-project/main/docs/diagram/uml-domain.png)

### Parsing and data store

`CsvParserService` reads the four formats, `validation.ts` checks files and their links, and `DataStore` keeps the data and supports in-app editing with referential integrity.

![Parser and data store](https://raw.githubusercontent.com/Decuayer/se302-term-project/main/docs/diagram/uml-parser.png)

### Constraints

`ScheduleConstraintValidator` checks SR-01 to SR-05 for single placements and for the full schedule; the candidate-slot generator offers only placements that satisfy every hard rule; the conflict report explains failures (SR-08).

![Constraints](https://raw.githubusercontent.com/Decuayer/se302-term-project/main/docs/diagram/uml-constraints.png)

### Scheduling engine

`ConflictGraph` orders the courses, `ExamSchedulerEngine` runs the MRV backtracking search, `relaxation.ts` enlarges the period (D-03), and `scoring.ts` ranks placements by the priorities in Settings (D-10).

![Engine](https://raw.githubusercontent.com/Decuayer/se302-term-project/main/docs/diagram/uml-engine.png)

### Worker and IPC

![Worker and IPC](https://raw.githubusercontent.com/Decuayer/se302-term-project/main/docs/diagram/uml-worker.png)

The diagrams are generated from Mermaid sources in [`docs/diagram/`](https://github.com/Decuayer/se302-term-project/tree/main/docs/diagram).

## Repository layout

```text
src/
├── core/                 # pure TypeScript, no Electron
│   ├── config/           # defaults of the T-0 decisions (period, slot labels, relaxation)
│   ├── constraints/      # SR-01 … SR-05 checks, candidate slots, conflict report
│   ├── engine/           # conflict graph, backtracking search, relaxation, scoring
│   ├── export/           # CSV, Excel (.xlsx) and PDF exports
│   ├── models/           # Student, Course, Classroom, TimeSlot, ExamAssignment, Schedule
│   ├── parser/           # CSV parsing and validation
│   └── store/            # DataStore (imported data and in-app editing)
├── main/                 # Electron main process
│   ├── ipc/              # handlers, validators, sender checks
│   ├── workers/          # scheduler worker thread and its manager
│   ├── main.ts, menu.ts, preload.ts, settingsStore.ts
├── shared/ipcTypes.ts    # typed IPC contract and DTOs
└── renderer/             # Next.js interface
    ├── pages/            # home, import, dashboard, students, courses, classrooms, daily, settings, help
    ├── components/       # ui/ design-system primitives, Onboarding/ProductTour, DataTable, SlotCard, EntityDetailDrawer, …
    ├── content/          # centralized TR/EN messages.ts and 10-section offline userGuide.ts
    ├── public/guide/     # 16 localized WebP screenshots for the offline Help guide
    ├── lib/              # view models (course, classroom, daily, student) and structured error localizer
    └── store/            # Zustand store
tests/
├── unit/                 # Vitest (core, IPC, renderer i18n parity & AST guardrails)
├── e2e/                  # Playwright for Electron (SRS Sec. 7 + onboarding tour)
└── packaging/            # Smoke test of the installed Windows package
```

## Technology

| Area          | Technology                                                                                      |
| ------------- | ----------------------------------------------------------------------------------------------- |
| Desktop shell | Electron 45                                                                                     |
| Interface     | Next.js 16 and React 19 through Nextron, Tailwind CSS, Zustand                                  |
| Language      | TypeScript 6 (strict)                                                                           |
| Exports       | ExcelJS for `.xlsx`, PDF from print-ready HTML                                                  |
| Tests         | Vitest (unit), Playwright for Electron (end to end)                                             |
| Quality       | ESLint, Prettier, TypeScript type checks                                                        |
| Packaging     | electron-builder: NSIS one-click installer and portable `.exe`                                  |
| CI/CD         | GitHub Actions: Linux and Windows checks, E2E under xvfb, packaged smoke test, release workflow |

## Security and reliability

- **Context isolation and sandbox** in the renderer; no Node.js access from the interface.
- **Validated IPC:** every handler checks that the call comes from the app's own window and validates its arguments before use.
- **No network:** the app makes no network requests and needs no account or server (NFR-05).
- **Never an invalid result:** each schedule is audited against SR-01 to SR-05 before it is shown (SR-08).
