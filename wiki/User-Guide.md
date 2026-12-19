# User Guide

This guide walks through Exam Scheduler from the first import to the exported timetable. The screenshots use the instructor's sample data: 250 students, 20 courses and 10 classrooms of 40 seats. The same guide is built into the app: press **F1** or open **Help**.

**Contents:** [Home](#1-home) · [Import Data](#2-import-data) · [Edit imported data](#3-edit-imported-data) · [Settings](#4-settings) · [Generate a schedule](#5-generate-a-schedule) · [Dashboard](#6-dashboard) · [Students](#7-student-schedules) · [Courses](#8-course-schedule) · [Classrooms](#9-classroom-schedule) · [Daily Slots](#10-daily-slot-matrix) · [Detail drawer](#11-entity-detail-drawer) · [Export](#12-export) · [Help](#13-help) · [No valid schedule](#14-when-no-valid-schedule-exists) · [Shortcuts](#keyboard-shortcuts)

---

## 1. Home

![Home](https://raw.githubusercontent.com/Decuayer/se302-term-project/main/wiki/images/01-home.png)

The start screen lists the four files the app needs. **Get Started** opens the step-by-step **Initial Setup** wizard right on Home (while **Import Data** in the sidebar opens all four file cards at once); **View Dashboard** shows the current state. The sidebar on the left leads to every page, and **TR / EN** at its bottom switches the language at any time. The **‹** button at the top folds the sidebar to icons only, which gives wide tables more room on smaller screens (`1024 × 700` minimum).

### First-run product tour

![First-run guided product tour](https://raw.githubusercontent.com/Decuayer/se302-term-project/main/wiki/images/15-onboarding-tour.png)

The first time you open Exam Scheduler, a welcome dialog offers a 7-step guided tour highlighting the sidebar, Import Data cards, schedule generator, result views, Settings, and Help. During the tour, the app temporarily loads clearly labelled **`DEMO DATA`** so every result view shows a realistic timetable without modifying your own files. Finishing or skipping (`Esc`) immediately returns to Real Mode and remembers that you have seen the tour; you can replay it anytime from **Help > Show Product Tour** or **Show the tour again** on the Help page.

## 2. Import Data

![Import Data](https://raw.githubusercontent.com/Decuayer/se302-term-project/main/wiki/images/02-import.png)

Each of the four files has its own card: **Students**, **Courses**, **Classrooms** and **Attendance Lists**. Click **Choose file** or drag the CSV file onto its card.

- A valid file turns the card to **Accepted** with its number of records.
- An invalid file is rejected with a message that names the line and the problem. The formats are described on **[Input Files](Input-Files)**.
- After every change the files are also checked against each other, for example an attendance list that mentions an unknown student.
- **Replace file** loads a corrected file, **Remove file** clears the card, **Edit Data** opens that dataset in the editor.

## 3. Edit imported data

![Post-Import Data Editor](https://raw.githubusercontent.com/Decuayer/se302-term-project/main/wiki/images/03-data-editor.png)

**Edit Imported Data** opens the editor without leaving the app. Its tabs cover students, courses, classrooms and enrollments:

- add a new student, course or classroom, **Rename** or **Delete** it,
- change a classroom's capacity,
- **Manage enrollments** of a student or course.

References stay consistent: renaming a course renames it in every attendance list. **Export Edited CSVs** saves the edited data as new input files.

## 4. Settings

![Settings](https://raw.githubusercontent.com/Decuayer/se302-term-project/main/wiki/images/04-settings.png)

Settings (`Ctrl+,`) has three tabs. The defaults follow the team decisions.

| Tab                         | What you can change                                                                                                                                                                                                                             |
| --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Algorithm & Priorities**  | A quick preset (_Balanced (Default)_, _Minimize Classrooms_, _Day Balance First_, _Chronological Packing_) or the **Priority Order** of the five criteria the engine uses to choose between valid placements. The hard rules always come first. |
| **Exam Period & Extension** | The default days and slots per day, the slot time labels, an optional start date (weekends skipped), and how far the period may grow when no schedule fits.                                                                                     |
| **System & Export**         | Institution and term names for exported headers, the CSV delimiter and UTF-8 BOM, the signature column on attendance sheets, and the scheduler time limit.                                                                                      |

The bar at the bottom shows **Unsaved changes** or **All changes saved**. Click **Save settings** to keep your changes; they apply to the next schedule and export. **Reset to defaults** asks for confirmation, then restores every setting.

## 5. Generate a schedule

At the bottom of **Import Data**, set the **Exam days** and **Slots per day** (default **5 × 4**) and click **Generate Schedule**.

- The engine runs in the background. A progress bar shows its phase, and **Cancel** stops it; the rest of the app stays usable.
- If the period is too short, the period is enlarged automatically (more slots per day first, then more days) and a message tells you the final size. With the sample data, 5 × 4 becomes **7 days × 6 slots**, because every pair of its 20 courses shares a student.
- A schedule is shown only after every hard rule has been checked. See **[Scheduling Rules](Scheduling-Rules)**.

## 6. Dashboard

![Dashboard](https://raw.githubusercontent.com/Decuayer/se302-term-project/main/wiki/images/05-dashboard.png)

The Dashboard sums up the current state:

- **Import status** of the four files.
- **Last scheduling result:** success or failure, every period adjustment made, and figures such as elapsed time, backtracks, classrooms used, days used and the quality score.
- **Export buttons** for the full schedule, classroom attendance rosters, and all courses, classrooms or students.

## 7. Student Schedules

![Student Schedules](https://raw.githubusercontent.com/Decuayer/se302-term-project/main/wiki/images/06-students.png)

Type all or part of a student ID, or click an ID in the quick list. Every imported student can be found, including students without exams.

- **Student summary:** total exams, exam days and the **timetable checks** (overlapping slots, consecutive exams, more than two exams a day).
- **Exam timetable:** the student's exams with day, time and classroom. Click a column header to sort.
- **Print timetable**, **Export Student** and **Export All Students** produce a copy; **Inspect Details** opens the [detail drawer](#11-entity-detail-drawer).

![Student daily calendar](https://raw.githubusercontent.com/Decuayer/se302-term-project/main/wiki/images/07-student-calendar.png)

The **Daily calendar** shows one card per day with every slot. Exams are highlighted, the free slots **between** two exams are marked as a gap, and the **x / 2** badge shows how many exams the student has that day. This makes both student rules visible at a glance: a gap between exams means no back-to-back exams, and the badge never goes above 2.

## 8. Course Schedule

![Course Schedule](https://raw.githubusercontent.com/Decuayer/se302-term-project/main/wiki/images/08-courses.png)

Pick a course to see its day, time, classroom(s) and every seated student, with seat numbers. The table below lists all courses; **search** by course code or classroom and **sort** by any column. **Open Full Inspector** opens the detail drawer; **Export Course** and **Export All Courses** export.

## 9. Classroom Schedule

![Classroom Schedule](https://raw.githubusercontent.com/Decuayer/se302-term-project/main/wiki/images/09-classrooms.png)

The room cards show each classroom's capacity and number of exams. The timetable of the selected room shows every exam with its occupancy as **students / capacity**. **Inspect Room & Rosters**, **Export Room** and **Export All Rooms** give the attendance lists per room.

## 10. Daily Slot Matrix

![Daily Slot Matrix](https://raw.githubusercontent.com/Decuayer/se302-term-project/main/wiki/images/10-daily.png)

The whole exam period on one screen: days as columns, slots as rows. Each card shows the course, its classroom and its number of students; empty slots are marked **Available**. Filter one **Exam day**, **Print** the matrix, or use **Export Matrix** and **Export Rosters**.

## 11. Entity detail drawer

![Entity detail drawer](https://raw.githubusercontent.com/Decuayer/se302-term-project/main/wiki/images/11-entity-drawer.png)

Click a student, course or classroom almost anywhere in the app to open its drawer: the full details, the seat-numbered student list per classroom, a filter, and links that jump to the related student, course or room. The drawer has its own **Export** button.

## 12. Export

![Export menu](https://raw.githubusercontent.com/Decuayer/se302-term-project/main/wiki/images/12-export-menu.png)

Every **Export** button offers three formats:

| Format                     | Best for                                          |
| -------------------------- | ------------------------------------------------- |
| **Excel workbook (.xlsx)** | Further editing; one formatted sheet per part     |
| **CSV file(s) (.csv)**     | Other software; delimiter and BOM set in Settings |
| **PDF document (.pdf)**    | Printing and sharing, with the institution header |

Available scopes: the full schedule, all or one course, all or one classroom (as an attendance and sign-in sheet, optionally with a blank signature column), all or one student, the daily matrix, and proctor attendance rosters.

## 13. Help

![Help](https://raw.githubusercontent.com/Decuayer/se302-term-project/main/wiki/images/13-help.png)

The built-in user guide works offline and has the same English / Turkish switch as the app. Its sticky table of contents links to ten illustrated sections with localized screenshots: Getting Started, Preparing Input Files, Generating a Schedule, Reading Result Views, Settings, Exporting Schedules, Rules and Terms (a plain-language glossary with muted specification references), Troubleshooting, FAQ, and About & Keyboard Shortcuts. Use **Show the tour again** in the top-right header to replay the 7-step onboarding tour at any time.

## 14. When no valid schedule exists

![Conflict report](https://raw.githubusercontent.com/Decuayer/se302-term-project/main/wiki/images/14-conflict-report.png)

If no valid timetable exists even after the period has grown to its limit (10 days × 6 slots by default), the app does **not** show a partial or invalid schedule. The Dashboard shows **Scheduling conflicts** instead: the blocked courses, the rule behind each one in plain language (such as **Classroom capacity**), and every period adjustment that was tried. In the example above, the imported classrooms had only 3 seats each, so no combination of rooms could seat a 40-student course. Raw backend diagnostics are tucked inside a collapsible **Technical details** section inside error alerts when needed.

Fix the data (for example a capacity in the [editor](#3-edit-imported-data)) or change the period, then generate again.

---

## Keyboard shortcuts

| Shortcut | Action                                                       |
| -------- | ------------------------------------------------------------ |
| `Ctrl+O` | Import Data                                                  |
| `Ctrl+,` | Settings                                                     |
| `F1`     | User Guide                                                   |
| `Esc`    | Close a dialog, drawer, or menu, or skip the onboarding tour |

The menu bar also has **Help > Show Product Tour** and **Help > About Exam Scheduler**.
