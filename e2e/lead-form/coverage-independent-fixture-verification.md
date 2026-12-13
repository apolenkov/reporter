# Independent fixture and verification contract

Part of [Lead form regression coverage](COVERAGE.md).

## Independent fixture and verification contract

- Each test owns its report/section state. Mutating tests must not depend on a
  preceding test, worker order or owner data. Global setup validates runtime
  configuration and initializes the owned session base without a reset. The
  automatic per-test fixture performs guarded reset/seed; node:test uses serial
  execution to isolate the shared authorized database. Explicit minimal
  conditions prepare that profile in their own test.
- Required fixture categories: current open/reopened draft; owning Lead and
  Head; another co-owner with private notes; Products with one/multiple owned
  stages; linked and standalone Activities; current and explicit Next records
  with stable lineage; Previous immutable snapshot; older published/archive
  items in paused/postponed/in-progress/planned/completed/cancelled states;
  automatically paused Current plan; carried continuation and explicit-Next
  precedence; long text and more than two lineage rows; covering risk; submitted
  fill sources, archived picker options, no-source and empty/unassigned cases. The no-source case explicitly uses the canonical `minimal` seed profile (`prisma/seeds/minimal/seed-minimal.ts`) after its own guarded preparation; the ordinary cases use `demo` plus the declared E2E overlay.
- The O18 item-count condition explicitly calls
  `prepareE2eData("demo", signal, "section-item-limit")` after its ordinary
  per-test baseline, just as minimal conditions prepare their own specialized
  state. The demo-only variant reuses canonical seed and normal overlay, passes
  the destructive guard, asserts expected owner/baseline count before mutation
  and fills exactly 100 valid own items with a final count assertion. Both
  parent and child reject another profile before reset. All fixture writes stay
  in the owned cancellable preparation group; the browser test creates no
  database client. Ordinary demo/minimal cases and the single automatic
  `beforeEach` reset are unchanged.
- History fixtures must include immutable published snapshots where the read
  model requires them. A persisted draft row alone does not prove Previous or
  Open work is rendered. Outcome, restore and week-move assertions compare
  observable historical text/lineage before and after the action.
- Guarded setup accepts **only `weeklyreport_e2e`**, validates loopback through
  `prisma/guards/_destructive-guard.ts`, requires
  `PRISMA_USER_CONSENT_FOR_DANGEROUS_AI_ACTION='e2e test database only'` on each destructive
  command and explicitly selects **Redis DB 15**. No alternative lane or DB 0
  access is authorized. The suite never starts or stops the application.
- Error tests declare network-failure injection at the exact read/save boundary,
  then restore real transport and verify actual persisted state. Pending-write cases use native offline/online state and await observable ACKs; the conflict-recovery case uses a separately named Lead session for the same author and verifies the real 409 response. They do not
  report a naturally occurring server/database failure. Assistant answer tests
  declare their deterministic stub and assert no save/submit/lifecycle request.
- Browser results and uncovered subcases are reconciled against a full run's
  exit code, pass/fail counts and source SHA. Confirmed product defects retain
  failed assertions and observable evidence.
  Any scenario absent from the written suite remains **NOT VERIFIED
  (test not written/no valid fixture)**; an absent or unreachable product control
  remains **N/A** with its source rationale, never PASS.
