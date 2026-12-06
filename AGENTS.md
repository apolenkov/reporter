# AGENTS.md

WeeklyReport is a pnpm/Turbo monorepo: Leads author weekly report sections, the
Head reviews, publishes and exports. Read the task's scope and the OpenSpec
contract first. These hard rules add to the owner's global instructions; the
ownership map and the full rules are in [docs/agent-rules.md](docs/agent-rules.md).

## Work and ownership

- Work in your own branch or worktree under `.worktrees/`; leave other
  sessions' files and processes alone; commit or hand off unique work.
- Use normal lefthook hooks and Conventional Commits; never bypass hooks or
  alter their skip conditions to make a check pass.
- A non-trivial behavior change starts with an OpenSpec change; audit-only work
  stays read-only. Production, secrets and anything sent outside on the owner's
  behalf keep their rules. Update `periodState` and the report lifecycle tuple
  atomically; tRPC routes use the seven canonical middleware builders.

## Database safety

- Destructive operations run only on exact, guard-approved synthetic targets:
  `weeklyreport_e2e` and the lanes `weeklyreport_e2e_lane_a_test` and
  `weeklyreport_e2e_lane_b_test`. Never on production, shared, unknown or
  unprovisioned targets, and never in a read-only audit.
- Before each one print the masked target, prove loopback and exact eligibility,
  require `prisma/guards/_destructive-guard.ts` and set its consent variable
  as [the rules](docs/agent-rules.md#database-safety) say. Redis uses an
  explicit DB; never flush 0, 13 or 14.

## Verify and deliver

For code, build or configuration changes run `pnpm format:check`, `lint`,
`typecheck`, `test`, `build` and `spec:check` on the reviewed tree. Open a pull
request to `main`, merge when CI is green, never bypass the pre-push hook.

## Browser verification

Browser acceptance uses agent-browser, one session per task; a visible defect,
a failed or an unknown result is not PASS. See
[the rules](docs/agent-rules.md#browser-verification).
