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

- Standing authority covers destructive operations on exact, guard-approved
  synthetic targets: `weeklyreport_e2e` and the lanes
  `weeklyreport_e2e_lane_a_test` and `weeklyreport_e2e_lane_b_test`; the rules
  list the cleanup it also covers there. It excludes production, shared, unknown
  and unprovisioned targets and read-only audits.
- Before each one verify the target and coordinate other sessions, print the
  masked target, prove loopback and exact eligibility, require
  `prisma/guards/destructive-guard.ts` and set its consent variable as
  [the rules](docs/agent-rules.md#database-safety) say. Before each
  database-backed test or E2E phase use a guarded reset and an explicit seed.
  Redis uses an explicit DB; never flush 0, 13 or 14.

## Verify and deliver

For application, build, dependency or runtime configuration changes run
`pnpm format:check`, `lint`, `typecheck`, `test`, `build` and `spec:check` on
the reviewed tree; text-only changes follow the shorter path in the rules. Open
a pull request to `main` and merge after review and the local checks pass. Pull
requests run the light `pr-checks.yml`; the full CI runs only on manual
dispatch (`gh workflow run ci.yml`). Browser acceptance uses
agent-browser, one session per task; a visible defect, a failed or an unknown
result is not PASS.
