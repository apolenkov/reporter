# ai-provider-test-queue Specification

## Purpose

Keeps the provider test request recoverable when the queue fails: a queued execution is claimed once and can be enqueued again, the audit records an enqueue only when one happened, and a retry never attaches to an execution of another suite version.

## Requirements

### Requirement: Provider test queue handoff is recoverable

The durable provider test execution MUST be claimable only from `queued` to
`running`. A request that finds an existing queued execution MUST enqueue it
again, and a duplicate request MUST reuse the same execution identity. A worker
MUST persist a terminal bounded outcome and timestamps without storing prompts,
provider response bodies, credentials, or report data.
While a worker is executing, revision test evidence and execution identity MUST
be persisted in one transaction guarded by the exact execution id, attempt,
`running` state, and provider revision id. A superseded attempt MUST NOT mutate
revision evidence, execution identity, audit events, capability-test metrics, or
the terminal execution row.

#### Scenario: Queue handoff is interrupted

- **WHEN** the database row is queued but the first queue enqueue is lost
- **THEN** a later test request re-enqueues the same queued execution
- **AND** the worker can claim it exactly once

#### Scenario: A stalled worker returns after a retry wins

- **WHEN** attempt 1 stalls, attempt 2 reclaims the same execution and persists
  its result, and attempt 1 later returns
- **THEN** the revision test evidence and execution identity remain those of
  attempt 2
- **AND** attempt 1 cannot complete or emit provider-test success side effects

### Requirement: A provider test request audits an enqueue only when it enqueued

`AiProviderDraftService.test` MUST record `ai_provider.test_queued` only for a request that
enqueued the provider test execution (a created execution or a queued one). A request that does not
enqueue MUST NOT record `ai_provider.test_queued` and MUST return the revision with its current
execution state. Re-enqueueing an execution that is already `running`, and recovery of an execution
whose job is gone, remain open for the C0890 Root decision.

#### Scenario: already running execution

- **WHEN** an administrator requests a provider test and the reusable execution is `running`
- **THEN** the returned revision shows the current execution state
- **AND** `ai_provider.test_queued` is recorded only if the request enqueued the execution

### Requirement: Retry identity collisions never cross suite versions

When creating a provider test execution loses a unique-identity race, the caller MUST be
attached to the existing row only if that row has the requested `testSuiteVersion`; otherwise the
original error MUST propagate.

#### Scenario: collision with another suite version

- **WHEN** the unique identity is taken by an execution of a different `testSuiteVersion`
- **THEN** the request fails with the original error instead of reusing that execution
