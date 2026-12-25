# Workflow: OpenSpec

Part of [Developer onboarding](onboarding.md).

## 8. Workflow: OpenSpec

Changes go through OpenSpec — a light "contract first, then code" process.

- `openspec/specs/` — the current product behaviour specifications.
- `openspec list --specs` — the list of specifications.
- Every change is validated against the contracts before the merge:
  `openspec validate <id> --strict`.

The typical cycle: describe a non-trivial behaviour → implement it → check the
specification and the code.

Tests live next to the product code. The root `pnpm test` runs the workspace
unit tests, the Prisma tests and the repository cleanliness and operations
checks. Run the database-backed API integration tests from the root with
`pnpm test:integration`. If Mailpit is unavailable, the command fails.

The API configs `vitest.integration.config.ts` and `vitest.coverage.config.ts`
load `.env.test`; `apps/web/vitest.config.ts` does not load this file. Under
the MVP single-database policy (the owner's decision of 2026-09-18, see
[`agent-rules.md`](agent-rules.md#database-safety)), normal local development
and sequential tests use the loopback database `weeklyreport_e2e` — the sample
[`.env.test.example`](../.env.test.example) carries only the E2E target. For
isolated acceptance runs the databases `weeklyreport_e2e_lane_a_test` and
`weeklyreport_e2e_lane_b_test` already exist; use them only after checking the
process owner and the exact address. The other lane databases are not
provisioned and must not be created without a new order from the owner. Each
test/E2E phase is preceded by a guarded reset and an explicit seed with the
mechanical token, so that phases do not inherit someone else's state: the
cleanup helper refuses if `DATABASE_URL` is missing or points to another host,
port or database name. The integration suites work from the reset baseline,
not from a cleanup. To start the cleanup, each command needs the mechanical
token `PRISMA_USER_CONSENT_FOR_DANGEROUS_AI_ACTION='e2e test database only'`;
a fresh owner permission for the named disposable target is not required. The
rules are in [`agent-rules.md`](agent-rules.md#database-safety).

User scenarios are checked in the running application through a real browser
per the [Browser verification](agent-rules.md#browser-verification) section:
before an action you name the expected observable consequence and confirm it
with DOM observations, network observations or a screenshot. An "unknown" or a
"failed" result is not a success; the deterministic checks stay the decisive
acceptance criteria — the unit/integration tests and the gates from section 7.
