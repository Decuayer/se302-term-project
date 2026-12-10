# Changelog

All notable changes to Exam Scheduler, grouped by feature. Numbers refer to pull requests. The [Release workflow](.github/workflows/release.yml) publishes the section of the tagged version as the release notes.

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
