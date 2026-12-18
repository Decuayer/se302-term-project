# Scheduling Rules

The scheduler places every course's exam in a **day**, a **time slot** and one or more **classrooms**. The rules come from the SRS (Section 4) and the team's [decision record](https://github.com/Decuayer/se302-term-project/blob/main/docs/md/decisions.md) (D-01 to D-10).

## Hard rules: never broken

| ID        | Rule                                                                                      |
| --------- | ----------------------------------------------------------------------------------------- |
| **SR-01** | A student has **at most two exams per day**.                                              |
| **SR-02** | A student never has exams in **consecutive slots** on the same day.                       |
| **SR-03** | An exam never exceeds the **capacity** of its classroom(s).                               |
| **SR-04** | A student is never in **two exams in the same slot**.                                     |
| **SR-05** | A classroom never hosts **two exams in the same slot**.                                   |
| **SR-08** | If no valid schedule exists, the app **reports it** and never shows an invalid timetable. |

SR-01 and SR-02 protect the students and are **never relaxed**, not even when no schedule can be found. Every result is checked against SR-01 to SR-05 before it is shown.

## Soft goals: optimized

| ID        | Goal                                                                                     |
| --------- | ---------------------------------------------------------------------------------------- |
| **SR-06** | Spread the exams **evenly over the days** of the period.                                 |
| **SR-07** | Use **no more classrooms than needed**, and spread the load over equally suitable rooms. |

## The exam period

| Setting              | Default                                                                                                       | Decision |
| -------------------- | ------------------------------------------------------------------------------------------------------------- | -------- |
| Days × slots per day | **5 × 4**                                                                                                     | D-01     |
| Slot times           | `09:00–11:00`, `11:30–13:30`, `14:00–16:00`, `16:30–18:30`; added slots are _Extra slot 5_ and _Extra slot 6_ | D-02     |
| Time limit of a run  | **60 s** (5–300 s in Settings)                                                                                | D-05     |

All values can be changed in **Settings > Exam Period & Extension**; the time labels are editable and an optional start date maps days to calendar dates, skipping weekends.

## Automatic period extension (relaxation)

If no valid schedule fits the requested period, the engine enlarges it automatically (D-03):

1. add one slot per day at a time, up to **6 slots**;
2. then add one day at a time, up to **10 days**.

Every step is listed on the Dashboard. SR-01 and SR-02 are never relaxed. Under **Automatic Period Extension** in Settings you can change the **Expansion Order** (slots first, days first, or only one of them) and the **Maximum Slots per Day** and **Maximum Exam Days**.

**Example (sample data).** Every pair of the 20 sample courses shares at least one student, so no two of them may share a slot or sit in neighbouring slots. With 4 slots a day only 2 exams fit, with 5 or 6 slots 3 exams. The engine therefore goes 5×4 → 5×5 → 5×6 → 6×6 → **7×6**, and finds a valid schedule there in well under a second.

## Classroom choice

1. **Smallest classroom that fits** the course first, so large rooms stay free for large courses (D-04).
2. A course is **split over several classrooms in the same slot** only when no single classroom can seat it, using as few rooms as possible. Each part fits its own room, and together they seat every student (D-04).
3. Among equally fitting rooms, the one **used least that day**, then **in the whole period**, is chosen; ties go by classroom ID, so every run gives the same result (D-10).

## Priorities and presets

Below the hard rules, the engine ranks the valid placements of a course by five criteria, in this default order (D-10). The order can be changed under **Priority Order** in **Settings > Algorithm & Priorities**.

| #   | Criterion                         | Prefers                                           |
| --- | --------------------------------- | ------------------------------------------------- |
| 1   | **Room Capacity Fit** (D-04)      | The smallest room, or the fewest rooms when split |
| 2   | **Balanced Exam Days** (SR-06)    | Days with fewer exams                             |
| 3   | **Chronological Order**           | Earlier (or later) days and slots                 |
| 4   | **Daily Classroom Load** (SR-07)  | The room used least that day                      |
| 5   | **Period Classroom Load** (SR-07) | The room used least in the whole period           |

| Preset                    | Idea                                                              |
| ------------------------- | ----------------------------------------------------------------- |
| **Balanced (Default)**    | Smallest fitting room, even days, then balanced rooms             |
| **Minimize Classrooms**   | Reuse rooms already in use, so fewer rooms need proctors          |
| **Day Balance First**     | Spread exams over the days first; place the largest courses first |
| **Chronological Packing** | Fill the earliest days and slots first                            |

## How the engine works

1. **Conflict graph.** Two courses are connected when they share a student. Connected courses may not share a slot (SR-04) or sit in neighbouring slots on the same day (SR-02).
2. **Ordering.** The most constrained course goes first: fewest remaining candidate slots (MRV), then most conflicts, then the largest course.
3. **Backtracking search.** For each course the candidate placements that satisfy every hard rule are generated, ranked by the priorities above, and tried in order. A dead end undoes the last choice and tries the next one.
4. **Relaxation.** If the search fails, the period is enlarged as described above and the search runs again.
5. **Verification.** The finished schedule is checked against SR-01 to SR-05 once more before it reaches the screen.

The search runs in a background worker thread, so the window stays responsive and **Cancel** works at any moment. Benchmarks with up to 160 courses are in [`docs/benchmark.md`](https://github.com/Decuayer/se302-term-project/blob/main/docs/benchmark.md).

## When no valid schedule exists

If the search fails even at 10 days × 6 slots, the app returns a **conflict report** instead of a timetable (SR-08, D3-6). The Dashboard lists the blocked courses, the rule behind each one with a plain-language reason (for example _"No available classroom combination can seat 40 enrolled students in 10 days × 6 slots"_), and every relaxation step that was tried. See the **[User Guide](User-Guide#14-when-no-valid-schedule-exists)**.
