# record-comment-save-coordination Specification

## Purpose

Coordinates record-comment writes with the section save transaction: comment inserts join the save transaction, anchors resolve by stable record lineage, and a stale anchor returns a typed conflict rather than a raw 500.

## Requirements

### Requirement: Comment inserts are coordinated with the section save transaction

`insertComment` MUST resolve its anchor and write the `RecordComment` inside
a single transaction that is ordered against `saveSection`'s lock — either by
taking the same `Report` row `FOR UPDATE` lock `saveSection` uses, or by
performing a `ReportSection.version` compare-and-set. A comment write MUST
NOT be able to commit unserialized between `saveSection`'s comment capture
and its delete-recreate of the target record.

#### Scenario: A comment written mid-save is not silently lost

- **GIVEN** a `saveSection` transaction has captured existing comments but
  has not yet completed its delete-recreate of the target record
- **AND** a reviewer posts a comment on that record concurrently
- **WHEN** both operations complete
- **THEN** the comment is either preserved through the recreate or the
  comment write observes a version conflict and returns a typed error
- **AND** the comment is never silently dropped

### Requirement: Comment anchors resolve by stable record lineage

`insertComment`'s anchor resolution MUST key off the target record's durable
stableId lineage, not its current raw primary key, so a comment posted while
a concurrent `saveSection` has already recreated the record's row still
anchors to the correct logical record.

#### Scenario: Anchor resolves after the record's PK has been recreated

- **GIVEN** a record whose PK was recreated by a `saveSection` delete-recreate
  after the comment's target was first identified
- **WHEN** the comment is inserted
- **THEN** it anchors to the record via its stableId lineage
- **AND** it is not orphaned by the PK change

### Requirement: A stale comment anchor returns a typed conflict, never a raw 500

`insertComment` MUST catch a Prisma foreign-key violation (`P2003`) raised
when a comment's anchor no longer exists at insert time and return a typed
conflict/not-found error. It MUST NOT let the raw database error surface to
the caller.

#### Scenario: Comment insert against a deleted anchor

- **GIVEN** the target Item/Risk/Decision has already been deleted by a
  concurrent `saveSection`
- **WHEN** `insertComment` is called against that anchor's stale PK
- **THEN** it returns a typed conflict/not-found error
- **AND** no unhandled `P2003` reaches the caller

### Requirement: A pending comment add locks its submitted draft

A record review comment composer MUST disable its textarea while an add request
is pending. Success MAY clear the submitted text; failure MUST retain it and
restore editing. An earlier success MUST NOT discard text accepted after submit.

#### Scenario: Comment add is pending

- **GIVEN** a reviewer submits a comment
- **WHEN** the add request is pending
- **THEN** the textarea cannot accept new text
- **AND** the submitted text remains visible

#### Scenario: Comment add fails

- **WHEN** the add request fails
- **THEN** the submitted text remains available for editing or retry

### Requirement: Review comment composition MUST enforce the shared text boundary locally

The review-comment composer MUST expose an associated 2,000-character limit
derived from the shared review schema. The boundary MUST measure the text the
composer submits: leading and trailing whitespace is not part of the comment, so
the associated counter, the empty/invisible check and the length check MUST all
use the draft's trimmed value while the raw draft stays visible and editable.
Empty or invisible-only comments and comments over the limit MUST block mutation
with concise field feedback. A comment mutation MUST carry exactly the validated
text, without a second normalization step. Over-limit input MUST remain
available for correction, and serialized server validation details MUST NOT be
displayed to the user. The composer MUST synchronously block repeated submissions in the same tick.

#### Scenario: A reviewer pastes an over-limit comment

- **WHEN** a reviewer pastes 2,001 characters into a review comment
- **THEN** the complete draft remains visible with associated limit feedback
- **AND** no comment mutation runs

#### Scenario: A reviewer submits a boundary-valid comment

- **WHEN** a reviewer submits 2,000 visible characters
- **THEN** exactly one comment mutation carries the valid anchor and full text

#### Scenario: Surrounding whitespace does not change the submitted comment

- **WHEN** a reviewer enters a draft whose trimmed content fits the limit but
  whose raw length exceeds it only by surrounding whitespace
- **THEN** the counter and the field feedback describe the trimmed payload and
  the composer admits the comment
- **AND** the mutation carries that trimmed payload while the raw draft stays
  visible

#### Scenario: Server validation rejects a comment

- **WHEN** the comment mutation returns serialized validation details
- **THEN** the composer preserves the draft and shows concise user-facing feedback
- **AND** raw serialized validation output is not rendered

#### Scenario: Two same-tick submits trigger only one mutation

- **GIVEN** a review-comment composer with valid text
- **WHEN** the submit action is triggered multiple times in the same tick before state re-render
- **THEN** exactly one comment mutation is dispatched
- **AND** subsequent same-tick submit calls are ignored by the synchronous guard

### Requirement: A delete confirmation follows the live comment and permission

An open review-comment delete confirmation with no delete in flight MUST close
without deleting when its comment is no longer in the record's current comment
list or the current actor may no longer delete that comment. A confirmation
whose delete is in flight MUST stay open until that delete settles. The server MUST remain the authority
for every delete.

#### Scenario: Review rights are withdrawn while the confirmation is open

- **WHEN** a reviewer has the delete confirmation open and the refreshed
  record no longer grants that reviewer review rights
- **THEN** the confirmation closes and no delete is requested

#### Scenario: The comment is removed elsewhere

- **WHEN** the comment under confirmation disappears from the refreshed list
- **THEN** the confirmation closes and no delete is requested

#### Scenario: The list refreshes while the delete is in flight

- **WHEN** the reviewer confirmed the delete and a refreshed list drops the
  comment before the delete settles
- **THEN** the confirmation stays open until the delete settles and then
  reports its outcome

### Requirement: The comment composer description keeps every live reference

The review-comment text field's accessible description MUST include the
character counter, the validation error while one is shown, and the feedback
message while one is shown. A validation error MUST NOT remove the feedback
reference. The limit hint MUST stay present while a validation error shows,
and the validation error MUST be a separate element carrying `role="alert"`.

#### Scenario: A delete outcome shows beside a draft error

- **WHEN** a reviewer holds an invisible-only draft and deletes a comment
- **THEN** the field's description contains the validation error and the
  delete outcome
- **AND** the field stays marked invalid

#### Scenario: A valid draft with feedback

- **WHEN** a reviewer holds a valid draft and a delete outcome is shown
- **THEN** the field's description contains the counter and the delete outcome
- **AND** the field is not marked invalid

#### Scenario: The hint survives a validation error

- **WHEN** the draft becomes invalid
- **THEN** the limit hint remains and the validation error is announced from
  its own `role="alert"` element

### Requirement: Comment feedback uses the existing code-point budget

The comment composer SHALL classify length feedback using the same code-point length as its current schema and character counter. Unsupported drafts within the existing budget SHALL retain the current visible-character refusal without a false over-limit error. This requirement does not change the limit, schema, raw draft retention or mutation admission.

#### Scenario: Unsupported draft remains within the code-point budget

- **WHEN** an invalid raw draft contains 1000 non-BMP characters and one unsupported NUL code point
- **THEN** the composer displays 1001 / 2000 and its existing visible-character refusal
- **AND** it retains the draft and does not submit a mutation

#### Scenario: Actual overflow retains its current refusal

- **WHEN** a raw draft contains 2001 non-BMP code points
- **THEN** the composer retains it and reports the existing over-limit refusal
- **AND** submission is permitted only after correction to a schema-valid draft within the existing budget

### Requirement: Comment counts use the current shared schema metric

The review-comment count SHALL measure Unicode code points, matching the existing shared validation maximum. It SHALL NOT count graphemes or UTF-16 units instead. The existing maximum, validation, trim behavior and complete over-limit draft retention SHALL remain unchanged.

#### Scenario: A boundary-valid non-BMP comment

- **WHEN** a reviewer pastes 2,000 non-BMP code points through the current composer
- **THEN** its associated count is 2,000 and the current schema-valid comment can be submitted

#### Scenario: A non-BMP overflow is corrected

- **WHEN** a reviewer pastes 2,001 non-BMP code points
- **THEN** the complete draft remains with a count of 2,001 and no mutation runs
- **AND** correcting it to 2,000 permits one comment command

### Requirement: Private incomplete anchors reject nonauthor comment writes

Reviewer comment creation and deletion MUST reject nonauthor writes against currently incomplete risk or decision anchors after locked lineage re-resolution. Creation MUST use the existing inaccessible-record not-found response; deletion MUST use the existing inaccessible-comment not-found response. Head/admin and comment ownership MUST NOT bypass this boundary. Item, complete-record and section-level review permissions remain unchanged.

Service prechecks MUST also apply the current anchor completeness and exact section-author boundary using the authenticated actor identity, before reviewer/group-specific checks or invoking a writer. A successful precheck MUST NOT replace the locked recheck.

#### Scenario: An already incomplete anchor is inaccessible at the service boundary

- **GIVEN** a risk or decision is incomplete before the comment command starts
- **WHEN** a nonauthor Head, admin or designated reviewer attempts creation or deletion, including deletion of their own existing comment
- **THEN** the service returns the inaccessible-record or inaccessible-comment response before invoking the coordinated writer
- **AND** moving the reviewer to another group does not disclose the private anchor through a different permission error
- **AND** the stored anchor and comment identities, text, authors and timestamps remain unchanged

#### Scenario: Save wins before a reviewer comment

- **GIVEN** a reviewer resolved a complete risk or never-published decision before its author cleared a detail
- **WHEN** that save commits before the comment acquires the Report lock
- **THEN** the locked recheck sees the now-incomplete surviving stableId and rejects creation as inaccessible without inserting a comment
- **AND** a known or stale physical anchor grants no access and discloses no draft text or completeness-specific error

#### Scenario: Comment wins before the incomplete save

- **WHEN** an otherwise authorized reviewer comment commits before the save makes its risk or never-published decision incomplete
- **THEN** the save preserves the comment identity, author and timestamp through row recreation
- **AND** nonauthors cannot read the hidden discussion or add further comments while its anchor is incomplete

#### Scenario: Existing comment deletion is not an exception

- **GIVEN** a comment exists on a currently incomplete risk or decision
- **WHEN** its reviewer author, a nonauthor Head or a nonauthor admin attempts deletion using a known comment ID
- **THEN** the locked recheck rejects as inaccessible and preserves the comment
- **AND** no reviewer-owned deletion exception grants private-anchor access

#### Scenario: Re-completion restores normal reviewer behavior

- **WHEN** the author completes the same risk or decision under its existing stableId
- **THEN** the preserved chronological discussion becomes visible under normal scope and authorized reviewer create/delete behavior resumes
- **AND** author ownership alone grants no reviewer permission and the item-only Lead reply route does not expand to risks or decisions
