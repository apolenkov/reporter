## Why

The OpenSSF Scorecard SAST check counts each recent commit of the default branch
that a code-analysis tool has checked. CodeQL starts only by hand, so commits
merged since 16 December carry no analysis and the check scores 8 of 10. Manual
dispatch alone does not attach analysis to the merged commits either. The
repository wants the branch analysis without reviving the heavy automatic CI:
CodeQL for JavaScript and TypeScript builds nothing (`build-mode: none`) and
finishes in a few minutes.

## What Changes

- `codeql.yml` starts on every push to `main` and keeps its manual start. The
  job, its pins and its permissions do not change.
- Pull requests and schedules do not start CodeQL: the owner keeps heavy checks
  manual.
- `ci.yml` and `scorecard.yml` keep their manual start.
- The `repository-quality` specification records the new start modes, and the
  README files, `SECURITY.md` and `docs/` repeat them.

## Out of scope

- Starting CodeQL on pull requests or on a schedule.
- Starting the full CI, the browser acceptance suite or Scorecard on push or
  schedule.
- Any change to the CodeQL query suite or job permissions.

## Impact

`.github/workflows/codeql.yml`; the `repository-quality` specification;
`README.md`, `README.ru.md`, `SECURITY.md`, `docs/sdlc.md`,
`docs/environment.md`; ADR 0026 and ADR 0031 notes.
