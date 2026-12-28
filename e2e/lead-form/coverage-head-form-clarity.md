# Head form clarity journey

Part of [Lead form regression coverage](coverage.md).

## Head form clarity journey

`head-form-clarity.test.ts` uses the same Node-test/agent-browser runner and
per-test guarded reset/seed as this suite. Its dedicated guarded overlay creates
two submitted authors (one Activity-only), an unavailable Activity parent and a
draft. Four authored cases cover queue Review, author focus, disclosure and original
risk/verdict network anchors; Read refresh/history, Slides and period intent reset;
draft opt-in; and published/archived read-only entry.

Targeted invocation: `pnpm exec node --import tsx --test e2e/lead-form/head-form-clarity.test.ts`.
`pnpm test:e2e` also discovers the file. Typecheck: `pnpm exec tsc --noEmit -p e2e/tsconfig.json`.

The suite is node:test driving the pinned agent-browser CLI 0.42.0 (verified at
start-up by `e2e/setup/environment/agent-browser-version.ts`). Run it with `pnpm test:e2e`
against the running web/API; it resets and seeds `weeklyreport_e2e` with Redis
DB 15 before every test, so exactly one e2e process may use that database at a
time: a second process (another session, an agent, an IDE run) wipes it
mid-test and shows up as `P2025` seeder failures or fields that lose their
value. The e2e global setup accepts `weeklyreport_e2e` by default; setting
`E2E_LANE=a` or `b` selects the provisioned lane database
(`weeklyreport_e2e_lane_a_test` with Redis DB 1, `weeklyreport_e2e_lane_b_test`
with DB 2) instead, and the setup then accepts only that lane's database and
Redis DB, from both the environment and the running app. Two runners with
different lanes share no data, but each lane still allows one process at a
time and must be claimed first (coordinator-inbox `LANE`), because API
integration tests and manual checks use the same lane databases. A lane run
needs its own app on its own ports: API `PORT` and `API_URL`, web `--port`,
`FRONTEND_URL`, `FRONTEND_URLS`, `APP_BASE_URL` and `PDF_BASE_URL` set to that
web origin (dev-login redirects to `FRONTEND_URL`), `DATABASE_URL`,
`E2E_DATABASE_URL` and `REDIS_DB` for the lane, and `E2E_BASE_URL` pointing at
that web origin. The denominator is the controls a Lead can reach
through `/reporter/report` and `/reporter/report/<reportId>`, including Report, Slides
and their dialogs. Head actions appear only where they complete a Lead
lifecycle scenario.

The inventory has **72 rows: 63 mapped capability groups and 9 explicit
source-only/execution dispositions**, reconciled against the actual actions,
assertions and source rather than titles alone. The runner registers **188 browser cases** across 26 test files.
Unwritten subcases and unavailable controls have explicit dispositions below.

| Browser test file                                                            | Authored cases |
| ---------------------------------------------------------------------------- | -------------: |
| `completion.cases.test.ts`                                                   |             13 |
| `completion.published-lineage-disables-fill.test.ts`                         |              8 |
| `completion.test.ts`                                                         |              6 |
| `contextual-records.test.ts`                                                 |              4 |
| `head-form-clarity.test.ts`                                                  |              4 |
| `incomplete-record-drafts/incomplete-record-drafts.test.ts`                  |              3 |
| `incomplete-record-drafts/lifecycle.test.ts`                                 |             18 |
| `incomplete-record-drafts/navigation.open-work-read-failure.test.ts`         |              5 |
| `incomplete-record-drafts/navigation.test.ts`                                |             10 |
| `incomplete-record-drafts/overview-layout.test.ts`                           |              3 |
| `incomplete-record-drafts/overview.cases.test.ts`                            |             23 |
| `incomplete-record-drafts/overview.continue-outcome-limits-preserve.test.ts` |              4 |
| `overview/interface-language.test.ts`                                        |              1 |
| `overview/overview.previously-planned-paused-verdict.test.ts`                |             10 |
| `overview/overview.test.ts`                                                  |             12 |
| `overview/reporter-entry.test.ts`                                            |              2 |
| `overview/retained-copy.test.ts`                                             |              3 |
| `overview/sections.test.ts`                                                  |             22 |
| `tests/circle/lead-input.test.ts`                                            |              2 |
| `tests/circle/report-circle.test.ts`                                         |              1 |
| `tests/guided-steps.test.ts`                                                 |              1 |
| `tests/header-fit.test.ts`                                                   |             10 |
| `tests/lead-week-page.test.ts`                                               |             16 |
| `tests/return-circle.test.ts`                                                |              2 |
| `tests/screen-quality.test.ts`                                               |              1 |
| `tests/word-wrapping.test.ts`                                                |              4 |
| Total                                                                        |        **188** |

The browser-free safety/helper tests in `e2e/setup/**/*.test.ts` are a separate
denominator run by `pnpm test:e2e-setup` (part of `pnpm test`); they do not
prove a Lead browser flow. Authored tests, unit tests and static gates are not
browser runtime evidence; run results belong to the run log outside the
repository. Same-SHA remote CI is verified separately.

Assistant response tests use a declared deterministic tRPC-response stub; they
prove UI response handling only, not backend answer generation or a live
model/provider response.

Wait policy: only CLI `open` has a 180-second outer process bound (cold
browser start, page load and the CLI's socket attempts; `open` has no
`--wait-until` option). Other commands and close retain 40 seconds, cleanup
45 seconds, and observable AX/URL waits 25 seconds. The wrapper adds no sleeps
or retries.
