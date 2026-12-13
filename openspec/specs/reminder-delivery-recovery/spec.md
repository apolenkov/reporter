# reminder-delivery-recovery Specification

## Purpose

Define how failed, stuck and stale reminder executions are recorded and recovered without duplicate sends. Core delivery guarantees live in reliable-reminder-delivery.

## Requirements

### Requirement: An enqueue failure is recorded, not swallowed

Requesting a reminder execution MUST NOT leave a committed `queued` row with no
job when the enqueue fails synchronously and the database accepts the
compensating write. The enqueue call MUST be guarded, and a synchronous enqueue
throw MUST mark the just-inserted execution `failed` with an error message — a
loud terminal state — rather than leaving an invisible `queued` row. When the
compensating `failed` write itself is rejected, the enqueue error MUST still be
logged and the request MUST reject with the compensation error; it MUST NOT
return a `failed` execution that was not persisted. The durable row then stays
`queued`, and the stuck-queued reaper owns its recovery. A single recipient's
failure MUST NOT abort the remaining recipients of the same scheduler tick: each
recipient in the deadline and escalation fan-out MUST be isolated so the loop
continues past a failure.

#### Scenario: A synchronous enqueue throw marks the execution failed

- **GIVEN** a reminder execution row committed as `queued`
- **WHEN** the immediately following enqueue call throws (for example, the queue
  backend is unavailable)
- **THEN** the execution is marked `failed` with the enqueue error message
- **AND** it is not left in `queued` with no corresponding job

#### Scenario: One recipient's failure does not abort the tick

- **GIVEN** a scheduler tick fanning out reminders to several recipients
- **WHEN** the request for one recipient throws
- **THEN** the failure is logged and that recipient is skipped
- **AND** the remaining recipients of the same tick are still processed

#### Scenario: A rejected compensation leaves a recoverable queued row

- **GIVEN** a scheduler tick fanning out deadline reminders to two recipients
- **WHEN** the first recipient's enqueue throws and the database rejects the
  compensating `failed` write
- **THEN** the enqueue error is logged and that request rejects with the
  compensation error, never with a `failed` execution
- **AND** the tick counts that recipient as failed, not requested, and still
  records and enqueues the second recipient
- **AND** the first execution remains durably `queued` with no error and no
  `sentAt`
- **AND** after the stuck-queued timeout the reaper re-enqueues it once under its
  execution id, and exactly one compare-and-set claim succeeds

### Requirement: A reaper re-enqueues stuck queued executions

A scheduled sweep MUST periodically re-enqueue reminder executions that are still
`queued` past a configured timeout — the pod-died-before-enqueue case, which
leaves no job and no `failed` marker and which the pinned dedupe key never
self-heals. The reaper MUST reclaim only `queued` executions; it MUST NOT
re-enqueue `sending` rows, because re-sending an in-flight row risks a duplicate.
A re-enqueued job MUST be safe against the original: the compare-and-set send
guard ensures whichever worker wins the `queued → sending` transition sends and
the other short-circuits. The reaper MUST use the execution id as the recovery
job id and, before adding it, remove an existing job with that id only when its
BullMQ state is terminal (`failed` or `completed`). It MUST never remove or
replace an active, waiting, delayed, or otherwise non-terminal job. This makes
recovery self-healing when a malformed pre-claim job is retained as failed,
while preserving the at-most-once DB claim guarantee.

#### Scenario: A burned queued execution self-heals

- **GIVEN** a `queued` execution whose enqueue never happened because the pod
  died before it, leaving no job
- **WHEN** the reaper runs after the timeout
- **THEN** it re-enqueues a job for that execution
- **AND** at most one worker dispatches it via the compare-and-set guard

#### Scenario: The reaper never automatically resends an in-flight row

- **GIVEN** an execution in the `sending` state
- **WHEN** the reaper runs
- **THEN** it does not re-enqueue that execution
- **AND** after the conservative timeout it records a terminal unknown-delivery
  failure for manual review

#### Scenario: A re-enqueued job does not double-send with the original

- **GIVEN** a re-enqueued job and a late-arriving original job for the same
  execution
- **WHEN** both are processed
- **THEN** only one wins the `queued → sending` transition and sends
- **AND** the other short-circuits without sending

#### Scenario: A retained failed job does not block reaper recovery

- **GIVEN** a queued execution has a retained failed BullMQ job with the same
  execution id because an earlier attempt rejected its malformed payload before
  claiming the database row
- **WHEN** the reaper recovers the queued execution
- **THEN** it removes that job only after observing the terminal `failed` state
- **AND** it adds a fresh job with the same execution id and current durable
  payload
- **AND** subsequent processing can claim the row and reach a terminal database
  state
- **AND** an active or waiting job with that id is never removed

### Requirement: Admin recovery retains at-most-once reminder state

Admin snapshot export and restore MUST round-trip every persisted reminder
execution, including its dedupe key, lifecycle status, exact validated queue
payload, send/error outcome, and persistence timestamps. Restore MUST insert or
update executions only after their referenced rules exist. It MUST NOT reset a
`sending` or `sent` execution to `queued`, because doing so could deliver an
already claimed reminder twice. The restored `updatedAt` MUST retain the age
used by stale-sending reconciliation.
An additive admin restore MUST merge this lifecycle monotonically: a stale
queued snapshot cannot overwrite a live `sending`, `sent`, or `failed` row.
Immutable execution identity and payload conflicts MUST fail closed rather than
being reconciled by overwriting live data. `updatedAt` is the first merge
barrier: an older snapshot never wins regardless of status, while equal
timestamps with different lifecycle data are a deterministic conflict. Even a
newer snapshot MUST NOT reset `sending`, `sent`, or `failed` to queued; recovery
rejects that transition instead of treating its timestamp as dispatch authority.

#### Scenario: recovery does not resend a completed reminder

- **GIVEN** a snapshot contains a `sent` execution
- **WHEN** the snapshot is restored and the same rule, cycle, and recipient are
  scheduled again
- **THEN** the persisted dedupe key resolves to the restored sent execution
- **AND** no new queue job is created

#### Scenario: recovery retains queued renderer input

- **GIVEN** a snapshot contains a `queued` execution
- **WHEN** the snapshot is restored
- **THEN** the execution stays queued with the exact `contractVersion: 1`
  payload and original lifecycle timestamps

#### Scenario: stale recovery does not reopen a terminal execution

- **GIVEN** a queued snapshot captured before the live execution advanced to a
  terminal outcome
- **WHEN** the admin recovery snapshot is applied
- **THEN** the terminal row and its dedupe key remain unchanged
- **AND** the execution cannot be enqueued again by the restore

### Requirement: Admin execution-history pagination does not truncate past a fixed row count

`listExecutions` MUST page reminder executions at the database level. A
rule's execution history MUST remain fully walkable via cursor pagination
regardless of how many executions have accumulated; pagination MUST NOT
silently stop because an in-memory slice ran out of rows.

#### Scenario: Execution history beyond 100 rows is still reachable

- **GIVEN** a reminder rule with more than 100 recorded executions
- **WHEN** an admin pages through `listExecutions` using the returned cursor
  repeatedly
- **THEN** every execution row is eventually returned
- **AND** `nextCursor` becomes `null` only after the true last row, not after
  a fixed 100-row slice

### Requirement: Automatic ticks never revive terminal failures

A `failed` execution is terminal for automated scheduling. A later scheduler
tick that resolves the same dedupe key MUST NOT move it back to `queued` and
MUST NOT enqueue another email. Only an explicit user-triggered manual
redispatch may opt into the guarded `failed → queued` transition.

#### Scenario: The next tick follows a final delivery failure

- **GIVEN** an execution exhausted its delivery attempts and is `failed`
- **WHEN** the automatic scheduler sees the same due rule on its next tick
- **THEN** it creates no new execution and enqueues no email
- **AND** the failed row remains terminal

#### Scenario: A user explicitly redispatches a failed reminder

- **GIVEN** a failed execution and a still-editable report
- **WHEN** an authorized user invokes manual redispatch
- **THEN** the service may atomically revive that execution under the same
  rule/report lifecycle lock and enqueue only after commit

#### Scenario: Publication wins after manual rule lookup

- **GIVEN** manual redispatch read an active rule for a failed execution
- **WHEN** publication commits before the atomic revival decision
- **THEN** the failed execution remains terminal
- **AND** no reminder job or email is dispatched

### Requirement: Stale sending records an unknown delivery outcome

SMTP dispatch and the database status write are not one atomic operation, so a
worker crash while `sending` cannot prove whether delivery happened. Once the
conservative sending timeout expires, the reaper MUST transition the row to
terminal `failed` with an explicit unknown-delivery error. It MUST NOT fabricate
`sent` and MUST NOT automatically retry. The transition count MUST increment
`cr_reminder_delivery_uncertain_total` and emit an operational warning.

#### Scenario: Worker crashes before SMTP

- **GIVEN** a worker claimed an execution and crashed before SMTP accepted it
- **WHEN** the sending timeout expires
- **THEN** the execution becomes an unknown-delivery terminal failure
- **AND** automation does not resend it

#### Scenario: Worker crashes after SMTP but before the sent write

- **GIVEN** SMTP accepted the email but the worker crashed before persisting
  `sent`
- **WHEN** the sending timeout expires
- **THEN** the indistinguishable execution receives the same unknown-delivery
  terminal failure and observability signal
- **AND** only an explicit manual decision can redispatch it

### Requirement: Dispatch results distinguish enqueue success from delivery

The reminder service MUST expose a failed outcome when enqueue fails or the
request resolves to an existing terminal failed execution. Scheduler totals MUST
count it as failed, never requested. The remaining recipients MUST continue
after a handled enqueue failure.

Manual dispatch MUST expose one shared response contract with `queued`,
`alreadyRequested`, `failed` and `skipped` nonnegative counts. An eligible
recipient MUST contribute to exactly one count. Dashboard confirmations MUST
describe successful enqueue as queued and deduplication as already requested;
neither outcome alone proves email delivery. Failed batches MUST retain and
display their successful counts and provide retry feedback.

#### Scenario: A newly created execution cannot enter the queue

- **WHEN** enqueue fails after the execution row is created
- **THEN** the execution is persisted as failed and the request reports failed
- **AND** manual and scheduler totals do not count it as successful
- **AND** the individual reminder control offers retry without a success check

#### Scenario: A batch contains both queue success and failure

- **WHEN** one recipient's enqueue fails and the next recipient succeeds
- **THEN** both recipients are attempted and their separate outcomes are counted
- **AND** batch feedback shows the queued and failed counts

#### Scenario: Manual revival fails to enqueue again

- **WHEN** an explicitly retried failed execution is revived but enqueue fails
- **THEN** it returns to failed and contributes only to the failed count
- **AND** a subsequent successful manual retry may queue that same execution

### Requirement: Error formatting preserves reminder failure transitions

The email-reminder worker MUST release an intermediate failed dispatch claim
or record the final dispatch failure even when inspecting or converting the
adapter's rejected value to text throws. Failed conversion MUST use the existing
`Unknown error` fallback. The worker MUST rethrow the original rejection.

#### Scenario: Unstringifiable rejection on the final attempt

- **WHEN** an adapter rejects the final SMTP attempt with a value whose text
  conversion throws
- **THEN** the worker records the reminder failure with `Unknown error`
- **AND** it rethrows the original rejected value without marking the reminder
  sent or releasing the terminal claim

#### Scenario: Unstringifiable rejection before the final attempt

- **WHEN** an adapter rejects an SMTP attempt with a value whose text conversion
  throws and another configured attempt remains
- **THEN** the worker releases the execution claim for the configured retry
- **AND** it rethrows the original rejected value without recording a terminal
  failure or marking the reminder sent

### Requirement: Terminal reminder replacement preserves the observed job identity

Reminder recovery with `replaceTerminal` MUST remove only a job matching its
captured snapshot while its state is failed or completed in the same atomic
decision. A concurrent retry or changed snapshot under the same stable job id
MUST be preserved. A changed-state or changed-identity outcome MUST
reject replacement before enqueue, preserving the original attempt and context.

#### Scenario: Public retry wins after a terminal recovery read

- **GIVEN** a failed reminder job has valid payload and a real durable execution
- **AND** recovery observed its terminal state and original job identity
- **WHEN** `admin.jobs.retryFailed` legally moves that same job to waiting
- **THEN** stale `replaceTerminal` rejects without removing or replacing it
- **AND** the waiting job retains its original payload, context and attempt history
- **AND** retaining the same id with a newly created job does not count as preservation

#### Scenario: A different terminal job reuses the same execution UUID

- **GIVEN** recovery observed terminal job A under an execution UUID
- **WHEN** A is removed and terminal job B uses that same id before arbitration
- **THEN** recovery preserves B and rejects replacement on changed identity

#### Scenario: The same failed job remains terminal

- **WHEN** the observed job remains failed, unlocked and identity-matching
- **THEN** recovery removes it with native queue cleanup and may enqueue fresh work
- **AND** the durable execution's existing claim guard remains authoritative

#### Scenario: The same completed job remains terminal

- **WHEN** the observed job remains completed, unlocked and identity-matching
- **THEN** recovery may remove it and enqueue the same stable execution id
- **AND** durable sent or in-flight executions are not reopened by queue replacement

#### Scenario: The job is genuinely missing

- **WHEN** initial lookup finds no job or atomic arbitration finds the observed job missing
- **THEN** recovery may enqueue with its existing stable-id deduplication behavior
- **AND** it does not report a successful removal of a job that was absent
- **AND** a job that appears before enqueue is never deleted to force replacement

#### Scenario: The job is already non-terminal or locked

- **WHEN** a waiting, active, delayed or otherwise non-terminal job occupies the id
- **THEN** recovery rejects replacement without deleting or overwriting the job
- **AND** a real worker's active lock remains protected by native queue semantics
