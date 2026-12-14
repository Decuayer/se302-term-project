# Release test plan: Exam Scheduler on a clean Windows machine

Task D1-6 (NFR-01, NFR-05, NFR-06, SRS Section 7), including the manual checks of [#27](https://github.com/Decuayer/se302-term-project/issues/27) (menu and About) and [#26](https://github.com/Decuayer/se302-term-project/issues/26) (responsiveness, cancel, timeout).

**This is a plan, not a report.** It contains no results. Copy it to `docs/release-test-report.md` when you run it, fill in the Result columns there, and don't change the expected results afterwards.

**Result column:** write `Pass`, `Fail` with an issue number, or `Blocked` with the reason. Never leave a step out silently.

**What can be tested now:** sections 1 to 5 and 9. Section 6 needs a build made after #65 was merged (`v0.2.0-rc.1` is older), and step 6.10 also needs D3-6. Section 7 needs such a build and the two data sets of D4-6; the commands are in section 7. Section 8 needs D2-5 and D2-6 and is **optional for v1.0.0** (decision D-09: the exports follow in v1.1). D1-6 is complete only when sections 1 to 7 and 9 pass on the build that becomes v1.0.0.

## Test run

| Field | Value |
| --- | --- |
| Date and time | |
| Tester | |
| App version and release link | |
| SHA-256 of the installer (`Get-FileHash <file>` in PowerShell) | |
| Windows edition, version and build (`winver`) | |
| VM software, CPU cores, memory | |

## 1. Prepare the VM

| # | Step | Expected result | Result |
| --- | --- | --- | --- |
| 1.1 | Create a VM with a fresh 64-bit Windows 10 or 11 and all updates. Install nothing else. | The desktop appears. | |
| 1.2 | In PowerShell, run `node -v`, `npm -v`, `git --version` and `python --version`. | None of them is installed (a Microsoft Store hint for Python is fine). | |
| 1.3 | Open Settings > Apps > Installed apps. | No development tool and no database is listed. | |
| 1.4 | Copy the four sample files from `data/` to `Documents\exam-data` (shared folder or download). | Four `.csv` files are there. | |
| 1.5 | Download both `.exe` files from the GitHub Release page in the VM's browser. | Both files are attached to the release and download completely. | |
| 1.6 | Take a snapshot named "clean". | You can return to this state. | |

## 2. Install and first start

| # | Step | Expected result | Result |
| --- | --- | --- | --- |
| 2.1 | Run `Exam-Scheduler-Setup-<version>.exe`. | SmartScreen may warn, because the file is not signed. **More info > Run anyway** continues. | |
| 2.2 | Wait for the installation. | It needs no questions and no administrator password. The app starts by itself. | |
| 2.3 | Look at the window and the taskbar. | Title "Ana Sayfa - Exam Scheduler", the calendar icon, no blank page and no error. The interface starts in Turkish. | |
| 2.4 | Close the app and start it from the Start menu, then from the desktop shortcut. | Both shortcuts are named "Exam Scheduler", show the calendar icon and start the app. | |
| 2.5 | Switch to **EN** at the bottom of the sidebar, close the app and start it again. | The interface is in English and stays in English. The labels below use English. | |
| 2.6 | Move and resize the window, close the app and start it again. | The window opens with the last size and position. | |
| 2.7 | Disconnect the VM from the network and start the app again. Stay offline up to the end of section 6. | The app works as before (NFR-05). | |
| 2.8 | Close the app and start the portable `.exe`. Open **Help > About Exam Scheduler**, then close it. | The portable version starts without installing and shows the same version. | |

## 3. Menu, Help and About (#27)

| # | Step | Expected result | Result |
| --- | --- | --- | --- |
| 3.1 | Look at the menu bar and press **Alt**. | The menus are **File**, **View** and **Help**. Alt moves the focus to the menu bar. | |
| 3.2 | Open **View**. | Zoom and full-screen items only. There is no Reload and no Toggle Developer Tools. | |
| 3.3 | Choose **File > Import Data…**, go back to Home and press **Ctrl+O**. | Both open the Import Data page. | |
| 3.4 | Choose **Help > User Guide**, go back to Home and press **F1**. | Both open the Help page, although the network is off. Its sections open and scroll. | |
| 3.5 | Choose **Help > About Exam Scheduler**. | A Windows dialog shows "Exam Scheduler", the version of this release, SE302 Section 1 Team 11, 2026-2027 Fall, the university and the six team members with their roles. **OK** closes it. | |
| 3.6 | Choose **File > Exit**. | The app closes. No "Exam Scheduler" process is left in Task Manager. | |

## 4. Import the sample files

Start on **Import Data** with all four cards on "Missing".

| # | Step | Expected result | Result |
| --- | --- | --- | --- |
| 4.1 | On Students, choose `sampleData_AllStudents.csv`. | Accepted · 250 records | |
| 4.2 | Drag `sampleData_AllCourses.csv` onto Courses. | Accepted · 20 records | |
| 4.3 | On Classrooms, choose `sampleData_AllClassroomsAndTheirCapacities.csv`. | Accepted · 10 records | |
| 4.4 | Look at **Generate Schedule**. | It is disabled, with the note that all four files must be accepted. | |
| 4.5 | On Attendance Lists, choose `sampleData_AllAttendanceLists.csv`. | Accepted · 20 records. **Generate Schedule** is now enabled. | |
| 4.6 | Open the Dashboard. | All four files are shown as accepted. | |

## 5. Invalid files

Create the test files in Notepad and save them as UTF-8. Every case must show **Rejected** with the reason on the card, and the app must keep running. After each case, import the correct sample file again.

| # | Step | Expected result | Result |
| --- | --- | --- | --- |
| 5.1 | Students: a copy of the students file renamed to `students.xlsx`. If the file dialog hides it, drop it onto the card. | `Unsupported file type ".xlsx". Choose the students file as .csv or .txt.` | |
| 5.2 | Students: an empty `empty.csv` (0 bytes). | `The file is empty.` | |
| 5.3 | Students: a file with only the line `ALL OF THE STUDENTS`. | `The file contains no student IDs.` | |
| 5.4 | Students: the courses sample file. | `This looks like the courses file, not the students file. Choose the correct file for this card.` | |
| 5.5 | Classrooms: the lines `ALL OF THE CLASSROOMS`, `Classroom_01;40`, `Classroom_02;forty`. | The file name with line 3 and `Capacity of Classroom_02 must be a positive integer, found "forty".` | |
| 5.6 | Attendance Lists: `CourseCode_01`, then `['Std_ID_001', 'Std_ID_999']`, an empty line, `CourseCode_99`, then `['Std_ID_002']`. | Rejected. The card names the unknown course `CourseCode_99` and the unknown student `Std_ID_999`. **Generate Schedule** is disabled. | |
| 5.7 | With all four samples accepted, replace Students with a file of only `ALL OF THE STUDENTS`, `Std_ID_001`, `Std_ID_002`. | Students is accepted with 2 records, and **Attendance Lists** changes to Rejected because of 237 unknown students. | |
| 5.8 | Import all four samples again, then choose **Remove file** on Classrooms. | The card goes back to Missing and **Generate Schedule** is disabled. | |

## 6. Generate a schedule and check the views

**Needs a build made after #65 was merged.** `v0.2.0-rc.1` is older: there a run must stop with "The scheduling engine is not available yet (task D3-4)", and no timetable may appear.

Write down the number of days and slots, so the results can be compared.

| # | Step | Expected result | Result |
| --- | --- | --- | --- |
| 6.1 | Import the four samples, keep 5 days and 4 slots per day, and choose **Generate Schedule**. | A schedule is generated within 60 seconds. All 20 courses share students pairwise, so the exam period must grow. With the limits of D-03, the expected result is 7 days × 6 slots. A message and the Dashboard say that the period was adjusted. | |
| 6.2 | Open **Courses**. | All 20 courses are listed once, each with day, time, classroom and student count. Selecting one shows its details. | |
| 6.3 | Compare the student count of three courses with the attendance file. | The numbers match. | |
| 6.4 | Open **Classrooms** and go through all rooms that have exams. | No room has two exams in one slot (SR-05), and no exam has more students than seats (SR-03, 40 seats). | |
| 6.5 | Open **Students** and check `Std_ID_170` and four more students against the attendance file. | Every course of the student appears once. There are at most two exams per day (SR-01), never in the same slot (SR-04) and never in consecutive slots (SR-02). | |
| 6.6 | Search for `Std_ID_013`, who has no course. | The student is found, with a message that there are no exams (#19). | |
| 6.7 | Open **Daily Slots** and go through all days. | The exams of all days add up to 20 courses and match the Courses view. | |
| 6.8 | Use **Print** on the student timetable and the daily matrix (print to PDF). | The PDF is readable and complete. | |
| 6.9 | Set 1 day and 1 slot and generate again. | The app extends the period step by step and reports it. It never shows a timetable that breaks a rule. | |
| 6.10 | Import a classrooms file with a single room of 1 seat and generate. | No schedule is shown. The app says that none exists and names the courses that can't be placed (SR-08, D3-6). | |

## 7. Responsiveness, cancel and timeout (#26)

**Needs a build made after #65 was merged.** It also needs two generated data sets (D4-6, [docs/benchmark.md](benchmark.md)). Make them on a development machine with the repository, then copy both folders to the test machine:

```bash
# about 10–20 s per run: steps 7.1–7.6 and 7.8
npm run dataset:generate -- --students 2400 --courses 120 --departments 12 --classrooms 30 --capacity 120 --courses-per-student 4 --out tmp/section7
# longer than 60 s: step 7.7
npm run dataset:generate -- --students 6000 --courses 300 --departments 30 --classrooms 40 --capacity 120 --courses-per-student 4 --out tmp/timeout
```

Each folder holds the four files to import: `AllStudents.csv`, `AllCourses.csv`, `AllClassroomsAndTheirCapacities.csv` and `AllAttendanceLists.csv`. The first set (2400 students, 120 courses, 30 classrooms) took 11.4 s and 6.6 s on the two benchmark machines. The second set (6000 students, 300 courses, 40 classrooms) took 128 s, about twice the timeout. If a run of the first set takes less than 10 s or more than 20 s on the test machine, use the other sizes listed in docs/benchmark.md and write the size used here: students ____, courses ____, classrooms ____.

| # | Step | Expected result | Result |
| --- | --- | --- | --- |
| 7.1 | Import the `tmp/section7` files and start a run. | The progress text or bar changes at least once a second. | |
| 7.2 | During the run, move and resize the window. | It moves smoothly and the title never shows "Not responding". | |
| 7.3 | During the run, open Dashboard, Courses and Help, and scroll the guide. | Every page opens at once. | |
| 7.4 | During the run, go back to Import Data. | **Generate Schedule** is disabled, so a second run can't start. | |
| 7.5 | Choose **Cancel** during the run. | "Cancelled" appears within about a second. | |
| 7.6 | Start a new run right after cancelling. | It starts normally. | |
| 7.7 | Import the `tmp/timeout` files, start a run and wait (D-05). | The run stops after about 60 seconds with a timeout message. The app stays usable and a new run can start. | |
| 7.8 | Start a run and close the window. | The app closes and no process is left in Task Manager. | |

## 8. Exports

**Optional for v1.0.0** (decision D-09): the exports D2-5 (CSV, Excel) and D2-6 (PDF) follow in v1.1. If they are not in the build, write `Blocked` and the task; this does not stop the release.

| # | Step | Expected result | Result |
| --- | --- | --- | --- |
| 8.1 | Export the schedule as CSV. | The file is saved where you chose. Its exams match the Courses view. | |
| 8.2 | Export as Excel and open the file on another computer. | One sheet per table, with the same exams. | |
| 8.3 | Export as PDF. | The PDF shows the timetable with every exam. | |
| 8.4 | Start an export and cancel the save dialog. | No file is written and no error appears. | |

## 9. Uninstall

| # | Step | Expected result | Result |
| --- | --- | --- | --- |
| 9.1 | Open Settings > Apps > Installed apps. | "Exam Scheduler" is listed with the version of this release and the publisher "SE302 Section 1 - Team 11". | |
| 9.2 | Uninstall it. | It needs no administrator password and reports no error. | |
| 9.3 | Look for the Start menu entry, the desktop shortcut and `%LOCALAPPDATA%\Programs\exam-scheduler`. | All three are gone. | |

## After the run

1. Save the filled copy as `docs/release-test-report.md`, with screenshots attached to the pull request or the Trello card.
2. Open an issue for every `Fail`.
3. Close #27 when section 3 passes, and #26 when section 7 passes.
4. Publish v1.0.0 only when sections 1 to 7 and 9 pass: add its section to `CHANGELOG.md`, then push the tag `v1.0.0`.
