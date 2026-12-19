<!--
Source of the GitHub Wiki (D6-5). Each .md file in wiki/ is one Wiki page with the same name;
_Sidebar.md and _Footer.md appear on every page. Images use absolute raw.githubusercontent.com
links to main, because the Wiki is a separate repository; the screenshots live in wiki/images/.
-->

<p align="center">
  <img src="https://raw.githubusercontent.com/Decuayer/se302-term-project/main/resources/icon.svg" alt="Exam Scheduler" width="96" />
</p>

<h1 align="center">Exam Scheduler</h1>

<p align="center">
  <b>Automated university exam scheduling for Student Affairs, as an offline Windows desktop app.</b><br />
  SE302 Software Engineering · Section 1 · Team 11 · İzmir University of Economics · 2026–2027 Fall
</p>

<p align="center">
  <a href="https://github.com/Decuayer/se302-term-project/releases/latest"><img src="https://img.shields.io/github/v/release/Decuayer/se302-term-project?label=download&color=f97316" alt="Latest release" /></a>
  <a href="https://github.com/Decuayer/se302-term-project/actions/workflows/ci.yml"><img src="https://github.com/Decuayer/se302-term-project/actions/workflows/ci.yml/badge.svg" alt="CI" /></a>
  <img src="https://img.shields.io/badge/Windows-10%20%7C%2011%20(64--bit)-0078D6" alt="Windows 10 and 11" />
  <img src="https://img.shields.io/badge/interface-English%20%7C%20T%C3%BCrk%C3%A7e-0f2d52" alt="English and Turkish" />
  <img src="https://img.shields.io/badge/offline-no%20server%20%C2%B7%20no%20database-16a34a" alt="Offline" />
</p>

<p align="center">
  <a href="https://github.com/Decuayer/se302-term-project/releases/download/v1.1.0/Exam-Scheduler-Setup-1.1.0.exe"><b>⬇ Download the installer (v1.1.0)</b></a>
  &nbsp;·&nbsp;
  <a href="https://github.com/Decuayer/se302-term-project/releases/download/v1.1.0/Exam-Scheduler-1.1.0-portable.exe">Portable .exe</a>
  &nbsp;·&nbsp;
  <a href="Installation">Installation guide</a>
  &nbsp;·&nbsp;
  <a href="User-Guide">User guide</a>
</p>

![Daily Slot Matrix](https://raw.githubusercontent.com/Decuayer/se302-term-project/main/wiki/images/10-daily.png)

## What it does

Exam Scheduler takes the four files Student Affairs already has (students, courses, classrooms with capacities, and attendance lists), checks them, and builds an exam timetable that **never breaks a mandatory rule**: no student sits more than two exams a day, no student has back-to-back exams, no exam overflows its classroom, and nobody is in two places at once. If the requested exam period is too short, the app enlarges it step by step and tells you exactly what it changed. If no valid timetable exists at all, it explains why instead of showing a broken one.

The result can be read per **student**, **course**, **classroom** and **day**, and exported to **Excel, CSV and PDF**, including attendance sheets for proctors.

## Highlights

| Feature                     | What it means                                                                                                                                                  |
| --------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 📥 **Import and validate**  | Drag and drop the four CSV files. Every file and the links between them are checked, with errors in plain English or Turkish.                                  |
| ✏️ **Edit in the app**      | Add, rename or remove students, courses and classrooms, change capacities and enrollments, and save the edited files back to CSV.                              |
| ⚙️ **Scheduling engine**    | Conflict graph and backtracking search in a background worker; live progress, a Cancel button and a 60 s limit.                                                |
| ✅ **Hard rules, always**   | SR-01 to SR-05 are verified on every result. An invalid timetable is never shown (SR-08).                                                                      |
| 📏 **Automatic relaxation** | Too few slots? The engine adds slots per day (up to 6), then days (up to 10), and lists every step on the Dashboard.                                           |
| ⚖️ **Fair timetables**      | Smallest fitting room first, exams spread over the days and the rooms; five priorities and four presets in Settings.                                           |
| 🔎 **Four result views**    | Students, Courses, Classrooms and the Daily Slot Matrix, with search, sorting, a detail drawer and print views.                                                |
| 📤 **Exports**              | Full schedule package, single course, classroom attendance sheets, student timetables and the daily matrix as .xlsx, .csv, .pdf.                               |
| 🧭 **Guided onboarding**    | Skippable first-run 7-step product tour using safe `DEMO DATA` previews; replayable anytime from Help or `Help > Show Product Tour`.                           |
| 🌐 **Offline, bilingual**   | No internet, account, server or database. Complete English and Turkish localization, structured error diagnostics, and an illustrated offline user guide (F1). |

## At a glance

| Import Data                                                                                                     | Student Schedules                                                                                           |
| --------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| ![Import Data](https://raw.githubusercontent.com/Decuayer/se302-term-project/main/wiki/images/02-import.png)    | ![Students](https://raw.githubusercontent.com/Decuayer/se302-term-project/main/wiki/images/06-students.png) |
| **Classroom Schedule**                                                                                          | **Settings**                                                                                                |
| ![Classrooms](https://raw.githubusercontent.com/Decuayer/se302-term-project/main/wiki/images/09-classrooms.png) | ![Settings](https://raw.githubusercontent.com/Decuayer/se302-term-project/main/wiki/images/04-settings.png) |

Every screen is explained step by step in the **[User Guide](User-Guide)**.

## Get started in five steps

1. **[Install](Installation)** `Exam-Scheduler-Setup-1.1.0.exe` and open **Exam Scheduler** (optionally follow the 7-step first-run tour).
2. Pick **TR** or **EN** at the bottom of the sidebar.
3. Open **Import Data** (`Ctrl+O`) and add the four files. The [sample files](https://github.com/Decuayer/se302-term-project/tree/main/data) work out of the box.
4. Choose the exam days and slots per day (default 5 × 4) and click **Generate Schedule**.
5. Read the timetable in **Students**, **Courses**, **Classrooms** and **Daily Slots**, and export what you need.

## Documentation

| Page                                     | Contents                                                                 |
| ---------------------------------------- | ------------------------------------------------------------------------ |
| **[Installation](Installation)**         | Requirements, installer and portable version, SmartScreen, uninstalling  |
| **[User Guide](User-Guide)**             | Every screen with screenshots, from import to export                     |
| **[Input Files](Input-Files)**           | The four file formats, examples and common validation errors             |
| **[Scheduling Rules](Scheduling-Rules)** | Hard and soft rules, the exam period, relaxation and the conflict report |
| **[Architecture](Architecture)**         | System architecture, process model, UML diagrams and technology          |
| **[Development](Development)**           | Building from source, tests, CI and the release pipeline                 |
| **[Team](Team)**                         | Team members, roles and project management                               |

## Project links

[Source code](https://github.com/Decuayer/se302-term-project) · [Releases](https://github.com/Decuayer/se302-term-project/releases) · [Changelog](https://github.com/Decuayer/se302-term-project/blob/main/CHANGELOG.md) · [Requirements (SRS)](https://github.com/Decuayer/se302-term-project/blob/main/docs/Software_Requirements_Specification.pdf) · [Design document](https://github.com/Decuayer/se302-term-project/blob/main/docs/SE302_DesignDocument_1_11.pdf) · [Issues](https://github.com/Decuayer/se302-term-project/issues)
