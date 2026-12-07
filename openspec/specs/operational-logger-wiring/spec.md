## Purpose

Ensure Nest service providers supply the shared operational logger as a
required dependency for every covered service that emits operational events.

## Requirements

### Requirement: Operational service providers require the shared APP_LOGGER

Production Nest providers MUST resolve the existing `APP_LOGGER` token
exported by `ConfigModule` and supply it as a required constructor dependency
for the focused admin services (`SnapshotAdminService`, `ProjectAdminService`,
`ReminderAdminService`, and `PeriodAdminService`), `PdfExportService`, and
`RemindersService`. Factory providers MUST resolve the token through their
`inject` arrays; native class providers MUST resolve it through
`@Inject(APP_LOGGER)`. These constructors MUST require an explicit logger
both in production composition and in direct construction, with no silent
null-logger fallback.

#### Scenario: Admin service providers resolve the shared logger

- **GIVEN** `AdminModule` is bootstrapped in the Nest application
- **WHEN** the DI container resolves a focused admin service provider
- **THEN** its provider supplies the token-resolved `APP_LOGGER` to the
  service constructor, not `undefined`

#### Scenario: PdfExportService provider resolves the shared logger

- **GIVEN** `PdfExportModule` is bootstrapped in the Nest application
- **WHEN** the DI container resolves the `PdfExportService` provider
- **THEN** its class provider supplies the shared `APP_LOGGER` through
  `@Inject(APP_LOGGER)` as the required second constructor argument,
  not `undefined`

#### Scenario: RemindersService provider resolves the shared logger

- **GIVEN** `RemindersModule` is bootstrapped in the Nest application
- **WHEN** the DI container resolves the `RemindersService` provider
- **THEN** its class provider supplies the shared `APP_LOGGER` through
  `@Inject(APP_LOGGER)` as the required second constructor argument,
  not `undefined`

#### Scenario: Direct construction requires the logger

- **GIVEN** a unit test constructs `PeriodAdminService` or `RemindersService`
  directly without passing a logger
- **WHEN** TypeScript checks the constructor call
- **THEN** it rejects the missing required logger argument
- **AND** neither constructor supplies a null-logger default

#### Scenario: Required logger constructors stay explicit

- **GIVEN** a unit test constructs `SnapshotAdminService`,
  `ProjectAdminService`, `ReminderAdminService`, or `PdfExportService`
- **WHEN** the constructor is called
- **THEN** the caller supplies the logger explicitly because those constructors
  do not provide a null-logger fallback

### Requirement: Audit reporting failures MUST NOT change a mutation outcome

A failure of the audit log stream, of the audit drop metric or of the error log
written when a durable audit row is dropped MUST NOT change the result of the
mutation that was audited.

#### Scenario: the audit log stream throws

- **WHEN** a mutation succeeds and the audit log stream throws while recording it
- **THEN** the caller receives the mutation's own result

#### Scenario: reporting a dropped audit row fails

- **WHEN** a mutation succeeds, the durable audit write fails, and the drop metric or the error logger throws
- **THEN** the caller receives the mutation's own result

#### Scenario: the durable row is attempted independently

- **WHEN** the audit log stream throws
- **THEN** the durable audit row is still attempted
- **AND** when the audit log fails to report a lost record, one stderr line names the procedure and the lost sink

#### Scenario: a failed mutation keeps its own error

- **WHEN** a mutation fails with its own error and the audit sinks throw
- **THEN** the caller receives the mutation's original error code

### Requirement: The local log file sink recovers after a failed write

When `LOG_DIR` is configured, a logger MUST fail closed at construction if the
directory cannot be created. After a file write fails, the next write from any
logger on that directory, including the shared `APP_LOGGER`, its children and
new loggers, MUST reopen the sink instead of writing into the failed stream. A
reopen failure during a log call MUST NOT throw; it MUST write one line to
stderr, and stdout/stderr MUST still carry the entry. `flush` MUST settle the
current stream's pending writes without reopening it.

#### Scenario: the same logger writes again after the fault clears

- **WHEN** an append to `app.log` failed and the cause is removed
- **THEN** the next entry from the same logger is written to `app.log`

#### Scenario: a child and a new logger reuse the recovered sink

- **WHEN** an append failed and the cause is removed
- **THEN** entries from a child logger and from a new logger on the same
  directory are written to `app.log`

#### Scenario: a failed reopen does not throw from a log call

- **WHEN** the sink must be reopened and its directory cannot be created
- **THEN** the log call returns normally
- **AND** stderr receives one `[logger] file reopen failed` line

#### Scenario: a configured directory that cannot be created fails closed

- **WHEN** a logger is constructed with a `LOG_DIR` that cannot be created
- **THEN** construction throws

### Requirement: The Nest adapter keeps an Error's own stack out of context

The Nest logger adapter MUST NOT record the second argument as `nestContext`
when the first argument is an Error, the second argument is exactly that
Error's `stack`, and no third argument is given. All other call shapes MUST
keep their current mapping.

#### Scenario: the static shutdown-hook form

- **WHEN** Nest logs `Logger.error(err, err.stack)` through the adapter
- **THEN** the entry carries the Error's name and stack
- **AND** the entry has no `nestContext`

#### Scenario: an Error with a context

- **WHEN** the adapter receives `error(err, "Caller")`
- **THEN** `nestContext` is `"Caller"` and the stack is the Error's own
