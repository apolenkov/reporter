# AGENTS.md

WeeklyReport is a pnpm/Turbo monorepo for weekly status reports. Read the task
and its OpenSpec contract first, and [docs/agent-rules.md](docs/agent-rules.md)
before database, UI or delivery work; both files apply.

## Work and ownership

- Work in your own branch or worktree under `.worktrees/`; leave other
  sessions' files and processes alone; commit or hand off unique work.
- Use normal lefthook hooks and Conventional Commits; never bypass hooks or
  alter their skip conditions to make a check pass.
- A non-trivial behavior change starts with an OpenSpec change; audit-only work
  stays read-only. Do not copy a skill's workflow into this file. Production,
  secrets and anything sent outside on the owner's behalf keep their rules.
  Update `periodState` and the report lifecycle tuple atomically; tRPC routes
  use the seven canonical middleware builders.

## Database safety

Follow the canonical [database safety rules](docs/agent-rules.md#database-safety)
before any database or Redis operation. Standing authority covers only exact,
guard-approved synthetic targets; never production, shared, unknown or
unprovisioned targets or a read-only audit. Verify eligibility before every
destructive operation.

## Verify and deliver

The pre-push hook runs `pnpm check:push` (addresses and secrets of the new
commits, format and linters of the changed files; no types, no tests). Once per wave, before the merge, run the full run on the assembled tree:
`pnpm check:full` and the short integration and browser set from
[docs/operations.md](docs/operations.md#full-run-before-a-merge); it aims at 10 minutes.
Coverage, every browser scenario, PDF, images and speed run
[before a release](docs/operations.md#full-run-before-a-release). `ci.yml` is a
backup and is not started. Open a pull request to `main` and merge after review
and the full run pass. Browser acceptance uses
agent-browser, one session per task; a visible defect, a failed or an unknown
result is not PASS.
