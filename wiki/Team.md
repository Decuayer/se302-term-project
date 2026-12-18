# Team

Exam Scheduler is the term project of **Team 11**, SE302 Principles of Software Engineering, Section 1, İzmir University of Economics, 2026–2027 Fall.

## Members and roles

| Member                   | Role                                        | Tasks       | Main parts of the code                                                                 |
| ------------------------ | ------------------------------------------- | ----------- | -------------------------------------------------------------------------------------- |
| **Demir Cücü**           | Project manager · Electron platform and IPC | D1-1 – D1-6 | Main process, secure IPC, worker thread, native menu, packaging and releases           |
| **Mehmet Çağan Karataş** | Data parsing and I/O                        | D2-1 – D2-6 | CSV parsers, validation, data store, CSV / Excel / PDF exports                         |
| **Çağrı Taşöz**          | Constraint validation                       | D3-1 – D3-6 | Hard rules SR-01 to SR-05, candidate slots, schedule audit, conflict report            |
| **Alp Salın**            | Scheduling engine                           | D4-1 – D4-6 | Conflict graph, backtracking search, relaxation, scoring, benchmarks                   |
| **Kutluay Aydın**        | Frontend: import and dashboard              | D5-1 – D5-6 | Layout, Home, Import, Dashboard, Courses, Classrooms, Settings, progress, toasts, Help |
| **Utku Durmaz**          | Frontend: matrix and student views · QA     | D6-1 – D6-6 | Students, Daily Slots, DataTable, slot and calendar cards, E2E tests, CI, this Wiki    |

Open questions of the requirements were decided together by the whole team (T-0, recorded as D-01 to D-10 in the [decision record](https://github.com/Decuayer/se302-term-project/blob/main/docs/md/decisions.md)).

## Milestones

| Milestone | Deliverable                                                  | Due        |
| --------- | ------------------------------------------------------------ | ---------- |
| M1        | Requirements document (SRS)                                  | 15.11.2026 |
| M2        | Design document                                              | 06.12.2026 |
| M3        | Installer, source code, GitHub Wiki and Release, in-app help | 20.12.2026 |

## How we worked

- **Tasks** on a [Trello board](https://trello.com/b/axYHITpF/project-management), each with a goal, steps, acceptance criteria and an owner.
- **Contributions** tracked in the Task Point System spreadsheet, with a link to every commit.
- **Follow-ups and reviews** as [GitHub issues](https://github.com/Decuayer/se302-term-project/issues).
- **Code** through task branches and pull requests into a protected `main`, reviewed by the project manager and checked by CI; see **[Development](Development)**.
- **Weekly meetings** with written meeting reports.
