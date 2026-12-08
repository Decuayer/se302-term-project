<!--
PR title format: [Dx-y] Short title, e.g. [D2-1] Students and courses parser
Commit format: Conventional Commits with the task ID, e.g. feat(parser): parse attendance blocks [D2-3]
-->

## Task

- **Task ID:** Dx-y
- **Trello card:** <!-- link to the Trello card -->

## Summary

<!-- One or two sentences: what this PR delivers and why. -->

## Changes

<!-- Bullet list of the main changes. Name any file outside your own task and explain why it changed. -->

-

## Acceptance criteria

<!-- Copy the acceptance criteria from the Trello card and say how each one was verified. -->

- [ ] Criterion 1 (verified by: …)

## How to test

<!-- Steps a reviewer can follow, e.g. commands to run, pages to open in `npm run dev`, sample files to import. -->

1.

## Screenshots

<!-- Required for UI tasks (before/after if the change alters an existing screen). Write "N/A" otherwise. -->
<!-- Attach screenshots to the PR description or the Trello card; don't commit them to the repository. -->

## Checklist

- [ ] `npm run lint` passes
- [ ] `npm run typecheck` passes
- [ ] `npm test` passes
- [ ] `npm run format:check` passes
- [ ] `npm run build:nopack` passes
- [ ] The task's `TODO [Dx-y | Owner]` lines are removed and no `NotImplementedError` is left in the implemented functions
- [ ] The task's `it.todo(...)` entries under `tests/unit` are converted into real tests
- [ ] Function names and signatures from the skeleton are kept
- [ ] No files of other owners are changed without a note in "Changes"
- [ ] Nothing private is committed: no `docs/info/`, `docs/csv/` or `*.private.md` notes, `node_modules/` or `.env`
