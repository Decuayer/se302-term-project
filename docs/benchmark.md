# Engine benchmark (D4-6)

How long the scheduling engine takes on generated data sets of increasing size, and which sizes to use for the responsiveness, cancel and timeout checks in section 7 of the [release test plan](release-test-plan.md).

## Setup

| Item | Value |
| --- | --- |
| Date | 14.12.2026 |
| Machine | AMD Ryzen 9 5900HX, 16 GB RAM, Windows 11 Pro |
| Runtime | Node v26.14.0 (the app runs the same engine in the worker thread of Electron v45.4.1) |
| Commit | branch `feat/D4-6-dataset-benchmark` |
| Engine settings | T-0 defaults: start at 5 days × 4 slots, relaxation up to 6 slots and 10 days (D-03) |

Every run generates its files with `scripts/generateDataset.ts`, imports them through `DataStore` exactly like the Import screen does, and runs `ExamSchedulerEngine` once. The time is `stats.elapsedMs` of the engine; parsing and writing the files are not included.

## Commands

```bash
npm run benchmark                     # the three sizes below
npm run benchmark -- --students 2400 --courses 120 --departments 12 --classrooms 30 --capacity 120 --courses-per-student 4
npm run dataset:generate -- --help    # every generator option
```

Generated files go to `tmp/`, which is ignored by git. A run is stopped after 120 s; change it with `--limit <seconds>`.

## Results

| Size | Students | Courses | Classrooms (seats) | Courses per student | Departments | Time | Backtracks | Relaxation steps | Final period | Result |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- | --- |
| small | 250 | 20 | 10 (40) | 3 | 1 | 0.04 s | 84 | 3 | 6 × 6 | schedule |
| medium | 2000 | 100 | 30 (120) | 4 | 10 | 6.7 s | 0 | 0 | 5 × 4 | schedule |
| large | 4000 | 200 | 40 (120) | 4 | 20 | 57.0 s | 0 | 0 | 5 × 4 | schedule |

The engine reports success only after `validateFullSchedule` finds zero violations (SR-08), so all three schedules are valid. Smaller versions of these shapes run in `npm test` (`tests/unit/engine/stress.test.ts`).

## Findings

1. **The 60 s timeout (D-05) is reached at about 200 courses.** The large size finishes in 57 s on this machine, so on a slower computer it can hit the timeout. 240 courses (4800 students, 24 departments, 40 rooms) were still running after 75 s. Inputs up to about 150 courses finish well inside the limit.
2. **The time grows with the cube of the number of courses**, not with backtracking: the medium and large sizes need no backtracks at all. At every step the engine recomputes the valid placements of every unplaced course to pick the one with the fewest (MRV). Keeping those candidate lists up to date incrementally (the forward checking left open in D4-5) would remove most of this work, if larger inputs are needed.
3. **Uniform course choice makes large inputs unsolvable.** When students pick any courses at random, nearly every pair of courses shares a student. SR-02 then allows at most 3 such exams per day, so more than 30 courses never fit the largest period of D-03 (10 days × 6 slots), and the engine reports SR-08 at once. The sample data has this shape too: its 20 courses only fit after relaxing to 7 days × 6 slots. The medium and large sizes therefore use `--departments`, where students take courses of their own department, as at a real university.

## Sizes for release test plan section 7

| Purpose | Command | Time here |
| --- | --- | --- |
| Run of 10–20 s (steps 7.1–7.6) | `npm run dataset:generate -- --students 2400 --courses 120 --departments 12 --classrooms 30 --capacity 120 --courses-per-student 4 --out tmp/section7` | 11.4 s |
| Run longer than 60 s (step 7.7) | `npm run dataset:generate -- --students 4800 --courses 240 --departments 24 --classrooms 40 --capacity 120 --courses-per-student 4 --out tmp/timeout` | more than 75 s |

On a slower virtual machine the first size may take longer than 20 s; if so, use `--courses 100 --students 2000 --departments 10`.
