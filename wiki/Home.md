# Exam Scheduler

**Automated University Examination Scheduling System**  
_SE302 Software Engineering — Section 1, Team 11 · İzmir University of Economics (2026–2027 Fall)_

Exam Scheduler is a standalone Windows desktop application designed for Student Affairs offices. It imports student, course, classroom capacity, and attendance list files, generates a conflict-free examination timetable that strictly satisfies all mandatory institutional rules, allows direct post-import editing and configurable optimization priorities, and exports formatted schedules and attendance rosters to Excel, CSV, and PDF.

---

## Key Features

- **Zero-dependency Windows Desktop App:** Built with Electron 45, Next.js 16, and TypeScript 6. Runs completely offline (NFR-05) with no external database, Node.js, or administrator rights required.
- **Strict Hard-Constraint Enforcement (SR-01 – SR-05, SR-08):**
  - At most **2 exams per student per day** (SR-01) — never relaxed.
  - **No consecutive exams** for any student on the same day (SR-02) — never relaxed.
  - **Classroom capacity compliance** (SR-03), with automatic multi-room splitting in the same slot when no single classroom fits (D-04).
  - **No overlapping exams** for any student (SR-04) or classroom (SR-05).
  - **Full post-generation audit (SR-08):** An invalid schedule is never shown; when no valid timetable exists, a structured Conflict Report names the blocked courses, affected students, and violated rules (D3-6).
- **Configurable Lexicographic Algorithm & System Settings:**
  - Reorder the 5 lexicographic optimization criteria (`Room Capacity Fit`, `Daily Load Balance`, `Chronological Order`, `Per-Day Room Balance`, `Overall Room Balance`) or choose from 4 built-in presets.
  - Configure course/room/slot strategies, editable slot time labels, optional exam start calendar date (with weekend skipping), automatic relaxation limits (D-03), solver timeout (D-05), and institution/term report headers.
- **Post-Import Data Editor:**
  - Add, rename, update capacities, or remove students, courses, classrooms, and course enrollments directly inside the app with automatic referential integrity, then export edited datasets back to CSV.
- **Interactive Views & Entity Detail Drawer:**
  - **Students:** Search every imported student (including those with no exams), view personal timetable, daily calendar card, and rule checks.
  - **Courses:** Searchable, sortable table with seated student pills.
  - **Classrooms:** Room timetable showing real `students / capacity` occupancy and quick-select room cards.
  - **Daily Slots:** Full day × time-slot matrix with day filtering and print modes.
  - Click any **Student**, **Course**, or **Classroom** anywhere in the app to open the **Entity Detail Drawer** with seat-numbered student lists and one-click cross-navigation.
- **Comprehensive Exports (CSV, Excel `.xlsx`, PDF):**
  - Export the full timetable package, per-course breakdowns with seated students, per-classroom attendance/sign-in sheets (with optional blank signature column), per-student personal schedules, daily matrices, and proctor attendance rosters.
- **Bilingual Offline Interface:** Full Turkish (`TR`) and English (`EN`) interface with built-in offline User Guide (`F1` / `Help > User Guide`).

---

## Download & Installation (Windows 10 / 11, 64-bit)

Download the latest release from the **[GitHub Releases](https://github.com/Decuayer/se302-term-project/releases)** page:

| Package                                 | Description                                                                                                            |
| :-------------------------------------- | :--------------------------------------------------------------------------------------------------------------------- |
| `Exam-Scheduler-Setup-<version>.exe`    | One-click installer for the current user (no administrator rights required); creates Start Menu and Desktop shortcuts. |
| `Exam-Scheduler-<version>-portable.exe` | Portable executable that runs directly without installation.                                                           |

> **SmartScreen Notice:** Because academic release binaries are not code-signed, Windows SmartScreen may display _"Windows protected your PC"_. Click **More info** → **Run anyway** to proceed.

### Quick Start

1. Launch **Exam Scheduler** (starts in Turkish; switch between **TR / EN** at the bottom of the sidebar at any time).
2. Click **Get Started** on Home (or open **Import Data** / `Ctrl+O`) and import the four CSV files (drag-and-drop or file picker).
3. _(Optional)_ Click **Edit Imported Data** to adjust capacities, courses, or enrollments, or open **Settings** (`Ctrl+,`) to customize algorithm priorities and slot labels.
4. Choose the desired number of exam days and slots per day, then click **Generate Schedule**.
5. Inspect the result across **Dashboard**, **Students**, **Courses**, **Classrooms**, and **Daily Slots**, click any entity for full details, and export to **Excel**, **CSV**, or **PDF**.

---

## Input File Formats (SRS Section 5)

Sample datasets (250 students, 20 courses, 10 classrooms of 40 seats) are included in the repository under [`data/`](https://github.com/Decuayer/se302-term-project/tree/main/data).

| Dataset                                                | Required Format                                                                                                      | Example                                           |
| :----------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------ |
| **Students** (`AllStudents.csv`)                       | Heading line, then one student ID per line                                                                           | `Std_ID_001`                                      |
| **Courses** (`AllCourses.csv`)                         | Heading line, then one course code per line                                                                          | `CourseCode_01`                                   |
| **Classrooms** (`AllClassroomsAndTheirCapacities.csv`) | Heading line containing at least one space, then `room;capacity` (positive integer)                                  | `Classroom_01;40`                                 |
| **Attendance Lists** (`AllAttendanceLists.csv`)        | Course code line followed by bracketed student IDs separated by `,`, `;`, or spaces, and a blank line between blocks | `CourseCode_01`<br>`['Std_ID_001', 'Std_ID_002']` |

---

## Architecture & Design Diagrams

Exam Scheduler separates pure domain logic (`src/core`), Electron IPC/worker orchestration (`src/main`), shared DTO contracts (`src/shared`), and the Next.js UI (`src/renderer`). Heavy CSP scheduling executes inside a Node.js `worker_threads` worker so the UI remains responsive and cancellable (NFR-02).

- **[System Architecture Diagram](https://github.com/Decuayer/se302-term-project/blob/main/docs/diagram/architecture.png)**
- **[Full UML Class Overview](https://github.com/Decuayer/se302-term-project/blob/main/docs/diagram/uml.png)**
- **Module UML Diagrams:** [Domain](https://github.com/Decuayer/se302-term-project/blob/main/docs/diagram/uml-domain.png) · [Parser & Store](https://github.com/Decuayer/se302-term-project/blob/main/docs/diagram/uml-parser.png) · [Constraints](https://github.com/Decuayer/se302-term-project/blob/main/docs/diagram/uml-constraints.png) · [CSP Engine](https://github.com/Decuayer/se302-term-project/blob/main/docs/diagram/uml-engine.png) · [Worker & IPC](https://github.com/Decuayer/se302-term-project/blob/main/docs/diagram/uml-worker.png)
- **Performance Benchmark Report:** [`docs/benchmark.md`](https://github.com/Decuayer/se302-term-project/blob/main/docs/benchmark.md)
- **Team Decisions Record (D-01 – D-10):** [`docs/md/decisions.md`](https://github.com/Decuayer/se302-term-project/blob/main/docs/md/decisions.md)

---

## Team — SE302 Section 1, Team 11

| Member                   | Role                                      | Owned Modules                                                                      |
| :----------------------- | :---------------------------------------- | :--------------------------------------------------------------------------------- |
| **Demir Cücü**           | Electron Platform & IPC (Project Manager) | `src/main/*`, `src/shared/ipcTypes.ts`, packaging & release pipeline (D1-1 – D1-6) |
| **Mehmet Çağan Karataş** | Data Parsing & I/O                        | `src/core/parser`, `src/core/store`, `src/core/export` (D2-1 – D2-6)               |
| **Çağrı Taşöz**          | Constraint Validation                     | `src/core/constraints` — hard rules, audit, conflict reports (D3-1 – D3-6)         |
| **Alp Salın**            | CSP Engine                                | `src/core/engine`, relaxation, scoring, benchmarks (D4-1 – D4-6)                   |
| **Kutluay Aydın**        | Frontend — Import & Dashboard             | Home, Import, Courses, Classrooms, Settings, Help & Layout (D5-1 – D5-6)           |
| **Utku Durmaz**          | Frontend — Matrix & Student, QA           | Students, Daily Slots, DataTable, E2E CI & Wiki (D6-1 – D6-6)                      |
