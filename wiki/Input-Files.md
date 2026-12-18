# Input Files

Exam Scheduler reads four plain-text files, one per card on **Import Data**. They follow the formats of the SRS (Section 5) and the instructor's sample data, which is in the repository's [`data/`](https://github.com/Decuayer/se302-term-project/tree/main/data) folder: 250 students, 20 courses, 10 classrooms of 40 seats and 20 attendance lists.

## General rules

- File type **`.csv`** or **`.txt`**, saved as **UTF-8** text.
- The **first line is a heading** and is skipped (for example `ALL OF THE STUDENTS IN THE SYSTEM`). For **Classrooms**, the heading must contain a space or not match `id;positiveInteger` (otherwise line 1 is read as a classroom row). If a single token without spaces on line 1 of Students or Courses looks like a heading, the app skips it and shows a warning so a real ID is never silently lost.
- Blank lines are ignored. Spaces around values are trimmed.
- A value that appears twice is kept once; the app shows a warning with both line numbers.
- Choosing the wrong file for a card (for example the courses file on the Students card) is detected and rejected.

## 1. Students

One student ID per line.

```text
ALL OF THE STUDENTS IN THE SYSTEM
Std_ID_001
Std_ID_002
Std_ID_003
```

## 2. Courses

One course code per line.

```text
ALL OF THE COURSES IN THE SYSTEM
CourseCode_01
CourseCode_02
CourseCode_03
```

## 3. Classrooms and their capacities

`classroomId;capacity` on each line, separated by a **semicolon**. The capacity is a positive whole number.

```text
ALL OF THE CLASSROOMS; AND THEIR CAPACITIES IN THE SYSTEM
Classroom_01;40
Classroom_02;40
Classroom_03;35
```

## 4. Attendance lists

Blocks of two lines: a course code, then the list of its students in square brackets. Blocks are separated by a blank line. IDs may be separated by commas, semicolons or spaces, with or without quotes.

```text
CourseCode_01
['Std_ID_001', 'Std_ID_017', 'Std_ID_042']

CourseCode_02
['Std_ID_003', 'Std_ID_017']
```

## Checks across the files

After every import or change, the four files are checked against each other:

| Check                                                                  | Result                                                                                                        |
| ---------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| A course code in the attendance lists is missing from the courses file | Error; fix one of the files                                                                                   |
| A student ID in the attendance lists is missing from the students file | Error; fix one of the files                                                                                   |
| A course has more students than all classrooms together can seat       | Warning; scheduling will end with a [conflict report](Scheduling-Rules#when-no-valid-schedule-exists) (SR-03) |
| A course has no registered students                                    | Warning; it needs no exam                                                                                     |
| A student is in no attendance list                                     | Allowed; the student is listed with "no exams"                                                                |

## Common messages

| Message                                                                  | Meaning and fix                                                               |
| ------------------------------------------------------------------------ | ----------------------------------------------------------------------------- |
| _The file is empty._                                                     | The file has no content.                                                      |
| _The file is not UTF-8 text. Save it as UTF-8 and try again._            | In Excel, use **Save As > CSV UTF-8**; in Notepad, choose **UTF-8** encoding. |
| _Unsupported file type ".xlsx". Choose the … file as .csv or .txt._      | Export the sheet to CSV first.                                                |
| _This looks like the courses file, not the students file._               | The file was dropped on the wrong card.                                       |
| _Expected a single identifier without spaces or punctuation, found "…"._ | A line holds spaces, punctuation, or more than one value.                     |
| _Expected "classroomId;capacity", found "…"._                            | Use a semicolon, not a comma, between room and capacity.                      |
| _Capacity of Classroom_03 must be a positive integer, found "…"._        | Write the capacity as a whole number such as `40`.                            |
| _Student list of CourseCode_05 is not closed with "]"._                  | The closing bracket is missing.                                               |
| _Duplicate course "CourseCode_07" (first seen on line 3); ignored._      | Warning only; the second copy is skipped.                                     |

All 25 parser and cross-file validation messages are fully localized in both **TR** and **EN** with the exact file name, line number, and value. When viewing in Turkish, the original English diagnostic remains available inside the collapsible **Teknik ayrıntılar** (_Technical details_) disclosure.

## Editing without re-importing

Small corrections, such as a capacity, a missing student or an enrollment, can be made in the app with **Edit Imported Data**. **Export Edited CSVs** writes the corrected data back in exactly these formats. See the **[User Guide](User-Guide#3-edit-imported-data)**.

## Generating test data

Developers can create larger data sets in the same formats with `npm run dataset:generate`; see **[Development](Development)**.
