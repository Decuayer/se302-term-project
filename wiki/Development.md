# Development

How to build, test and release Exam Scheduler from source. Most users only need the **[installer](Installation)**.

## Prerequisites

- **Node.js 26** (see `.nvmrc`) and **Git**
- Windows 10/11 to build the Windows installer; development and tests also run on Linux and macOS

## Get started

```bash
git clone https://github.com/Decuayer/se302-term-project.git
cd se302-term-project
npm install
npm run dev
```

`npm run dev` starts the app with hot reload: changes in `src/renderer` refresh the window, changes in `src/main` restart it. In development the user data goes to a separate `(development)` folder, so it never mixes with an installed copy.

## Commands

| Command                                   | What it does                                                                                                                     |
| ----------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `npm run dev`                             | Start the app in development mode                                                                                                |
| `npm run lint`                            | ESLint                                                                                                                           |
| `npm run format` / `npm run format:check` | Prettier: fix / check formatting                                                                                                 |
| `npm run typecheck`                       | TypeScript checks of the main process and the renderer                                                                           |
| `npm test`                                | Unit tests (Vitest)                                                                                                              |
| `npm run test:coverage`                   | Unit tests with a coverage report                                                                                                |
| `npm run build:nopack`                    | Build without packaging (needed before the E2E tests)                                                                            |
| `npm run test:e2e`                        | End-to-end tests (Playwright for Electron)                                                                                       |
| `npm run build:win64`                     | Windows installer and portable `.exe` in `dist/`                                                                                 |
| `npm run test:packaging`                  | Smoke test of the installed Windows app                                                                                          |
| `npm run docs:screenshots`                | Regenerate the 16 localized WebP screenshots for the offline Help guide                                                          |
| `npm run dataset:generate`                | Generate a larger data set in the input formats                                                                                  |
| `npm run benchmark`                       | Run the engine benchmark (see [`docs/benchmark.md`](https://github.com/Decuayer/se302-term-project/blob/main/docs/benchmark.md)) |

Example: `npm run dataset:generate -- --students 2000 --courses 120 --classrooms 40 --out tmp/large`.

## Tests

- **Unit tests** (`tests/unit`, Vitest) cover the parsers, the data store, every hard constraint, the engine, relaxation and scoring, the exports, the IPC handlers and validators, classroom/course/daily/student view models, TR/EN key parity (`i18nParity.test.ts`), an AST no-hardcoded-strings check (`noHardcodedStrings.test.ts`), structured error localization, and production route guards (`noSeatMapRoute.test.ts`).
- **End-to-end tests** (`tests/e2e`, Playwright for Electron) start the real app, import the sample files, generate a schedule and check the four views. They cover all six acceptance checks of SRS Section 7, the reject→replace→remove import lifecycle, conflict reporting, navigation during a run, Demo Mode parity, and the 7-step onboarding tour.
- **Packaging test** (`playwright.packaging.config.ts`) installs and starts the built Windows package, verifies the native menu, About version, secure bridge, onboarding dismissal, sample import, and hard-rule-validated schedule generation.

Before opening a pull request, all of these must pass:

```bash
npm run lint
npm run format:check
npm run typecheck
npm test
npm run build:nopack
```

## Continuous integration

GitHub Actions runs on every pull request and every push to `main`:

| Workflow        | Job              | Runs on       | Checks                                                |
| --------------- | ---------------- | ------------- | ----------------------------------------------------- |
| CI              | `verify`         | Ubuntu        | Lint, format, types, unit tests, build                |
| CI              | `verify-windows` | Windows       | Lint, types, unit tests, build                        |
| CI              | `e2e`            | Ubuntu + xvfb | End-to-end tests; traces of failures are uploaded     |
| Windows package | `package`        | Windows       | Builds the installer and runs the packaged smoke test |

`main` is protected: changes arrive only through reviewed pull requests with green checks.

## Releases

Pushing a [Semantic Versioning 2.0.0](https://semver.org/) tag `vMAJOR.MINOR.PATCH` (for example `v1.0.0` for initial stable, `v1.1.0` for backward-compatible new features, `v1.0.1` for bug-fix patches, or a hyphenated pre-release like `v1.1.0-rc.1`) starts the **Release** workflow: it extracts the matching section of [`CHANGELOG.md`](https://github.com/Decuayer/se302-term-project/blob/main/CHANGELOG.md) as the release notes, builds and smoke-tests the Windows package, and publishes the installer and portable `.exe` on the [Releases page](https://github.com/Decuayer/se302-term-project/releases). Before a major release the app is also checked on a clean Windows machine with the [release test plan](https://github.com/Decuayer/se302-term-project/blob/main/docs/release-test-plan.md).

## Contribution workflow

1. Update `main`: `git checkout main` and `git pull origin main`.
2. Create a task branch: `git checkout -b feat/<task-id>-<short-description>` (or `fix/…`, `docs/…`, `test/…`).
3. Commit with [Conventional Commits](https://www.conventionalcommits.org/) and the task ID, for example `feat(ui): add student schedule view [D6-1]`.
4. Push the branch and open a pull request to `main` titled `[D6-1] …`, describing the change and how it was tested.
5. After review and green CI, the project manager merges it.

The full rules are in the [README](https://github.com/Decuayer/se302-term-project#readme).

## Documents

- [Software Requirements Specification](https://github.com/Decuayer/se302-term-project/blob/main/docs/Software_Requirements_Specification.pdf)
- [Design document](https://github.com/Decuayer/se302-term-project/blob/main/docs/SE302_DesignDocument_1_11.pdf)
- [Team decisions D-01 to D-10](https://github.com/Decuayer/se302-term-project/blob/main/docs/md/decisions.md)
- [UI Design Guidelines](https://github.com/Decuayer/se302-term-project/blob/main/docs/md/ui-guidelines.md)
- [Engine benchmark](https://github.com/Decuayer/se302-term-project/blob/main/docs/benchmark.md)
- [Release test plan](https://github.com/Decuayer/se302-term-project/blob/main/docs/release-test-plan.md)
