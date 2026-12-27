# admin-stage-assignment Specification

## Purpose

Defines how a stage's assigned lead is saved and kept consistent.

## Requirements

### Requirement: Stage Assignment Save Is Atomic Against The Composite Unique Constraint

Saving a stage assignment MUST use a single atomic `upsert` keyed on the
`StageAssignment` composite unique constraint (`stageId`, `projectId`)
instead of a separate existence read followed by a `create` or `update`.
Two concurrent saves for the same stage/project pair MUST NOT raise an
unhandled unique-constraint error to either caller, and MUST leave one row in a
state matching one of the two calls. When neither call names the assignee it
saw, both MUST resolve successfully.

#### Scenario: Concurrent reassign of the same stage/project resolves without error

- **GIVEN** a `Stage` and `Project` with no existing `StageAssignment` row
- **WHEN** two `saveStageAssignment` calls for that same `stageId`/`projectId`
  pair, naming different users and no seen assignee, run concurrently
- **THEN** both calls resolve without throwing
- **AND** exactly one `StageAssignment` row exists for that stage/project pair
- **AND** its `userId` matches one of the two concurrent callers.

#### Scenario: Sequential reassign still updates the existing row in place

- **GIVEN** an existing `StageAssignment` row for a stage/project pair
- **WHEN** `saveStageAssignment` is called again for the same pair with a
  different `userId`
- **THEN** the same row `id` is returned with the new `userId`
- **AND** no second row is created for that stage/project pair.

### Requirement: Stage assignment writes reject a stale assignee

`admin.saveStageAssignment` MUST accept an optional `expectedUserId`: the
assignee the administrator saw, or `null` for an unassigned stage.
`admin.deleteStageAssignment` MUST accept the seen assignee the same way. When
it is present, the server MUST read the slot under the write locks and, if it
holds somebody else, fail with the `CONFLICT` error and the stable
record-changed message, writing nothing. A save that picks the person who
already holds the slot MUST succeed. The recovery write after a lost
unique-key race MUST apply the same rule. When the field is omitted, the
previous behaviour MUST remain so tabs opened before this version keep working.
The web MUST always send it.

#### Scenario: The second administrator does not replace the first pick

- **GIVEN** two administrators loaded an unassigned stage of the same product
- **WHEN** the first assigns one lead and the second then assigns another
- **THEN** the second call fails with `CONFLICT` and the record-changed message
- **AND** the first lead stays assigned

#### Scenario: Both pick the same lead

- **WHEN** the second administrator picks the lead who already holds the stage
- **THEN** the call succeeds

#### Scenario: A stale removal keeps the newer assignee

- **GIVEN** an administrator sees one lead on a stage that was since given to
  another, or already cleared
- **WHEN** the administrator removes the assignment
- **THEN** the call fails with `CONFLICT` and nothing is deleted

### Requirement: A refused stage pick stays visible

After a refused stage assignment write the web MUST reload the assignments, say
that another administrator changed the record, and keep the refused person named
next to the stage, with an explicit action that assigns that person over the
reloaded value.

#### Scenario: The refused pick is applied on purpose

- **GIVEN** a pick was refused because another administrator saved first
- **THEN** the stage shows the stored assignee and the editor names the refused
  person
- **WHEN** the administrator chooses to assign that person anyway
- **THEN** the save names the reloaded assignee as the one seen

### Requirement: Stage assignment editor uses shared loading and retry states

While stage assignments, stages or the product group are loading, the stage
assignment editor MUST render the shared admin loading skeleton with its busy
status. When any of those reads fails, the editor MUST render the shared error
block with a Retry action that requests the failed reads again.

#### Scenario: Stage assignments are loading

- **WHEN** any stage-assignment read is still loading
- **THEN** the editor renders the shared skeleton as a busy status
- **AND** no retry action is shown

#### Scenario: Stage assignment read fails

- **WHEN** any stage-assignment read fails
- **THEN** the editor renders the shared error block with a Retry action

#### Scenario: Stage assignment retry

- **GIVEN** the stage assignment error block is shown
- **WHEN** the admin activates Retry
- **THEN** the stage, assignment and product-group reads are requested again
