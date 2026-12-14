# Engine benchmark (D4-6)

How long the scheduling engine takes on generated data sets of increasing size, and which sizes to use for the responsiveness, cancel and timeout checks in section 7 of the [release test plan](release-test-plan.md).

## Setup

| Item | Machine A (first run, Alp Salın) | Machine B (review re-run, Demir Cücü) |
| --- | --- | --- |
| Date | 14.12.2026 | 14.12.2026 |
| Machine | AMD Ryzen 9 5900HX, 16 GB RAM, Windows 11 Pro | Apple M4 Pro, 24 GB RAM, macOS |
| Runtime | Node v26.14.0 | Node v26.8.1 |

The app runs the same engine in the worker thread of Electron v45.4.1. Engine settings are the T-0 defaults: start at 5 days × 4 slots, relaxation up to 6 slots and 10 days (D-03).

Every run generates its files with `scripts/generateDataset.ts` (seed 1) and imports them through `DataStore` exactly like the Import screen does. The benchmark stops if a file is rejected or reports any issue. Then it runs `ExamSchedulerEngine` once and checks the result with `validateFullSchedule`. The time is `stats.elapsedMs` of the engine; generating, parsing and validating the files are not included.

## Commands

```bash
npm run benchmark                     # the three sizes below (about 25 s on machine B)
npm run benchmark -- --students 2400 --courses 120 --departments 12 --classrooms 30 --capacity 120 --courses-per-student 4
npm run dataset:generate -- --help    # every generator option
```

Generated files go to `tmp/`, which is ignored by git. A run is stopped after 120 s; change it with `--limit <seconds>`.

The stress tests in `npm test` (`tests/unit/engine/stress.test.ts`, about 1 s) use smaller versions of these shapes and run in CI on every pull request. The sizes below are too slow for CI and run only with `npm run benchmark`.

## Results

Students take 3 courses each in the small size (any course, like the sample data) and 4 courses of their own department in the others. Backtracks, relaxation steps, the period, the rooms used and the violations are the same on both machines, because the generator and the engine are deterministic. Only the time differs.

| Size | Students | Courses | Classrooms (seats) | Departments | Time A | Time B | Backtracks | Relaxation steps | Final period | Rooms used | Violations |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- | ---: | ---: |
| small | 250 | 20 | 10 (40) | 1 | 0.04 s | 0.03 s | 84 | 3 | 6 × 6 | 2 | 0 |
| medium | 2000 | 100 | 30 (120) | 10 | 6.7 s | 3.8 s | 0 | 0 | 5 × 4 | 5 | 0 |
| **large** | 3200 | 160 | 40 (120) | 16 | not measured | **17.9 s** | 0 | 0 | 5 × 4 | 8 | 0 |
| at the limit | 4000 | 200 | 40 (120) | 20 | 57.0 s | 35.4 s | 0 | 0 | 5 × 4 | 10 | 0 |
| over the limit | 6000 | 300 | 40 (120) | 30 | — | 128.3 s | 0 | 0 | 5 × 4 | 15 | 0 |

The engine reports success only after `validateFullSchedule` finds zero violations (SR-08), and the benchmark checks it again.

**The large size stays under the 60 s timeout (D-05).** It takes 17.9 s on machine B. Scaled by the factor of 1.6 to 1.8 between the machines, it would take about 30 s on machine A. The 200-course size was the first large size, but at 57 s on machine A it was too close to the limit to count as safe.

## Findings

1. **The 60 s timeout (D-05) is reached at about 200 courses on a typical laptop.** Inputs up to about 160 courses finish well inside the limit. Real term data of the size in the project description (hundreds of students, tens of courses) takes well under a second.
2. **The time grows with about the cube of the number of courses**, not with backtracking: the medium and larger sizes need no backtracks at all. At every step the engine recomputes the valid placements of every unplaced course to pick the one with the fewest (MRV). Keeping those candidate lists up to date incrementally (forward checking) would remove most of this work. It is not needed for the requirements: the D4-5 target is met with a wide margin (#73), and the timeout ends a run that is too large with a clear message.
3. **Uniform course choice makes large inputs unsolvable.** When students pick any courses at random, nearly every pair of courses shares a student. SR-02 then allows at most 3 such exams per day, so more than 30 courses never fit the largest period of D-03 (10 days × 6 slots), and the engine reports SR-08. The sample data has this shape too: its 20 courses only fit after relaxing to 7 days × 6 slots. The medium and larger sizes therefore use `--departments`, where students take courses of their own department, as at a real university.

## Sizes for release test plan section 7

Generate the files on a development machine, then copy the folder to the test machine. Each command writes the four files `AllStudents.csv`, `AllCourses.csv`, `AllClassroomsAndTheirCapacities.csv` and `AllAttendanceLists.csv`.

| Purpose | Command | Time A | Time B |
| --- | --- | ---: | ---: |
| Run of 10–20 s (steps 7.1–7.6, 7.8) | `npm run dataset:generate -- --students 2400 --courses 120 --departments 12 --classrooms 30 --capacity 120 --courses-per-student 4 --out tmp/section7` | 11.4 s | 6.6 s |
| Run longer than 60 s (step 7.7) | `npm run dataset:generate -- --students 6000 --courses 300 --departments 30 --classrooms 40 --capacity 120 --courses-per-student 4 --out tmp/timeout` | — | 128.3 s |

The 300-course set runs about twice as long as the timeout even on the faster machine, so it reaches the timeout on any test machine. The 240-course set first proposed took 65.7 s on machine B, too close to 60 s to rely on.

If the first set runs for less than 10 s on the test machine, use `--students 3200 --courses 160 --departments 16 --classrooms 40` (the large size). If it runs for more than 20 s, use `--students 2000 --courses 100 --departments 10` (the medium size).
