# Contributing to Exam Scheduler

Thank you for contributing to **Exam Scheduler**! This document outlines our development setup, branching and pull-request standards, UI guidelines, testing gates, and SemVer release workflow.

Please note that this project follows a [Code of Conduct](CODE_OF_CONDUCT.md). By participating, you agree to uphold it.

---

## Development Setup

**Prerequisites:** Node.js `>= 22.12.0` (Node.js 26 recommended; see `.nvmrc`) and Git.

```bash
git clone https://github.com/Decuayer/se302-term-project.git
cd se302-term-project
npm ci
npm run dev
```

`npm run dev` launches both the Next.js renderer dev server (with hot reload) and the Electron shell (isolated `(development)` user-data directory).

---

## Branching & Pull Request Workflow

`main` is protected: all changes arrive via reviewed pull requests with green CI. Direct pushes, force pushes, and history rewrites on `main` are blocked.

1. Sync `main` and branch from it:
   ```bash
   git checkout main
   git pull origin main
   git checkout -b feat/<short-slug>   # or fix/, docs/, test/, chore/, ci/, perf/
   ```
2. Keep commits focused and formatted with [Conventional Commits](https://www.conventionalcommits.org/):
   - `feat(scope): description`
   - `fix(scope): description (#issue)`
   - `docs(scope): description`
   - `test(scope): description`
   - `chore(scope): description`
3. Before opening a PR, run the full local quality gate:
   ```bash
   npm run format:check
   npm run lint
   npm run typecheck
   npm test
   npm run build:nopack
   ```
   For UI or IPC changes, also run `npm run test:e2e`.
4. Open a pull request against `main` using the [Pull Request Template](.github/pull_request_template.md).
5. Wait for all four CI checks (`CI/verify`, `CI/verify-windows`, `CI/e2e`, `Windows package`) and at least one approving review. Pull requests are merged using **Create a merge commit** to preserve commit traceability.

---

## UI & Localization Guidelines

- **Design System:** Every renderer screen must use the shared tokens in `src/renderer/styles/globals.css` and shared components in `src/renderer/components/ui/`. Read [docs/md/ui-guidelines.md](docs/md/ui-guidelines.md) before modifying UI components.
- **No Internal Codes in UI:** Never display task IDs (`D1-1`..`D6-6`), decision IDs (`D-01`..`D-10`), requirement IDs (`SR-`, `FR-`, `NFR-`), or issue numbers in user-facing labels, buttons, toasts, or headings. They belong only in code comments, docs, tests, and the muted reference tags inside the Help Glossary.
- **Complete TR/EN Localization:** All user-facing copy lives in `src/renderer/content/messages.ts`. Automated tests (`i18nParity.test.ts` and `noHardcodedStrings.test.ts`) enforce key parity and reject hardcoded JSX strings or inline language ternaries.
- **Offline Help Screenshots:** If you change any screen visually, regenerate the 16 localized WebP screenshots with `npm run build:nopack && npm run docs:screenshots`.

---

## Versioning & Releases

Exam Scheduler follows **[Semantic Versioning 2.0.0](https://semver.org/)** (`MAJOR.MINOR.PATCH`):

- **`MAJOR`** (`v2.0.0`): breaking changes to input formats, IPC contracts, or persisted settings.
- **`MINOR`** (`v1.1.0`): backward-compatible new features or significant UI/UX enhancements on top of `v1.0.0`.
- **`PATCH`** (`v1.1.1`): backward-compatible bug fixes only.
- **Pre-releases** (`v1.2.0-rc.1`): hyphenated tags for release candidates of the _next_ version (never lower than an existing stable tag).

To cut a release:

1. Add a `## [X.Y.Z] - YYYY-MM-DD` section to [CHANGELOG.md](CHANGELOG.md) following [Keep a Changelog](https://keepachangelog.com/) and verify it with `node scripts/releaseNotes.mjs X.Y.Z`.
2. Merge the changelog PR into `main` and confirm all `main` CI workflows pass.
3. Push an annotated tag `vX.Y.Z` on `main`:
   ```bash
   git tag -a vX.Y.Z -m "Release vX.Y.Z"
   git push origin vX.Y.Z
   ```
4. The [Release workflow](.github/workflows/release.yml) automatically sets the app version from the tag, builds and smoke-tests the Windows installer & portable `.exe`, and publishes the GitHub Release.
