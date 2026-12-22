## MODIFIED Requirements

### Requirement: Reopen Action Requires Confirmation

Clicking the "Reopen" button MUST open a confirmation dialog that
explains the consequence ("Leads will regain edit access"). The dialog MUST
state that submitted sections return to draft and must be submitted again, and
MUST NOT claim that the reopen can be reversed. The reopen
mutation MUST fire only after explicit confirmation; the user MUST be
able to cancel without side effects.

#### Scenario: User confirms the reopen

- **WHEN** the user clicks "Reopen" and confirms in the dialog
- **THEN** the reopen mutation fires
- **AND** on success a toast displays "Period reopened"
- **AND** the period list refetches; the period's `periodState` transitions to
  `open` and its `periodStatus` becomes `reopened`

#### Scenario: User cancels the confirmation

- **WHEN** the user clicks "Reopen" and dismisses the dialog
- **THEN** no mutation fires
- **AND** the period remains with `periodStatus: "published"` and
  `periodState: "published"`

#### Scenario: The dialog makes no reversal promise

- **WHEN** a head or admin opens the reopen confirmation
- **THEN** it says that earlier submissions are not restored and leads must submit again
- **AND** it does not say that the action can be reversed later

### Requirement: Publish Now Requires Confirmation

Clicking "Publish now" on an open period in the Admin Periods list MUST open the
same publish confirmation as the report page. It MUST name the period and its
date range and state that the period is published immediately and Leads
lose edit access. The publish mutation MUST fire only after explicit
confirmation, exactly once per confirmation; the user MUST be able to cancel
without side effects. While the request is pending the dialog MUST NOT be
dismissible and MUST NOT accept a second confirmation.

#### Scenario: User confirms the publish

- **WHEN** the user clicks "Publish now" and confirms in the dialog
- **THEN** the publish mutation fires once for that period
- **AND** on success a toast displays "Period published" and the dialog closes

#### Scenario: User cancels the confirmation

- **WHEN** the user clicks "Publish now" and dismisses the dialog
- **THEN** no mutation fires and the period stays open

## ADDED Requirements

### Requirement: The publish confirmation states publication readiness

Every publish entry point (the report page, the lead form header and the Admin
Periods list) MUST show the same confirmation content for the same report:
submitted sections out of expected ones, approved sections out of submitted
ones, pending section return requests, and unfinished records left out of the
publication. For a live report read by a head or admin, `weeklyReport.get` MUST
return `publicationReadiness` with the approved and pending-request totals
across every group, without names, texts or groups. The dialog MUST label the
counts as covering every group, because a head's own request queue covers only
their group. A section counts as approved
only while it is submitted, has an approval of its current version and has no
current changes request. Missing readiness data MUST be shown as unavailable,
never as zero. The confirm action MUST be unavailable while the counts load and
when no section is submitted. The Periods list MUST NOT enable it from counts
loaded by an earlier open, including while a failed load is repeated.

#### Scenario: A week with gaps is about to be published

- **GIVEN** 5 of 10 sections are submitted, none is approved and one return request is pending
- **WHEN** a head opens the confirmation on the report page or an admin opens it in the Periods list
- **THEN** both dialogs show 5 of 10 submitted, 0 of 5 approved and 1 return request
- **AND** the counts are labelled as covering every group
- **AND** the confirm action is labelled "Publish anyway"

#### Scenario: Everything is submitted and approved

- **GIVEN** every expected section is submitted and approved and no return request is pending
- **WHEN** the confirmation opens
- **THEN** it shows the complete totals without a warning
- **AND** the confirm action is labelled "Publish & lock"

#### Scenario: An approval of an older version does not count

- **GIVEN** a section was approved, returned to draft and submitted again
- **WHEN** `weeklyReport.get` computes readiness
- **THEN** that section is not counted as approved until its current version is approved

#### Scenario: Other roles do not receive readiness

- **WHEN** a lead or viewer reads `weeklyReport.get`
- **THEN** the response has no `publicationReadiness`

#### Scenario: Readiness cannot be loaded in the Periods list

- **WHEN** the report read fails after an admin opens the publish confirmation
- **THEN** the dialog says that the counts could not be loaded and offers to load them again
- **AND** no publish mutation can be sent from it

#### Scenario: The Periods list is offline

- **GIVEN** an admin opened and closed the confirmation, and then the connection was lost
- **WHEN** the admin opens the confirmation again
- **THEN** the dialog says that the counts could not be loaded
- **AND** the confirm action is unavailable

### Requirement: Period lifecycle confirmations wait for the server

Publish and reopen confirmations on every surface MUST follow the shared
confirmation outcome contract in `shared-confirm-delete-dialog`: they close only
after success, keep a failure inside with Retry, and say when they wait for a
connection.

#### Scenario: Publishing from the report page is refused

- **WHEN** a head confirms publishing and the server refuses
- **THEN** the dialog stays open with the reason and a Retry action
- **AND** the period is still shown as not published

#### Scenario: Reopening without a connection

- **GIVEN** the browser is offline
- **WHEN** a head confirms Reopen period
- **THEN** the dialog stays open and says that the action will run when the connection returns

### Requirement: Archiving a period requires confirmation

Archive on the Admin Periods list and on the report page MUST open the shared
confirmation dialog. It MUST name the period, say that the report leaves the
active lists and stays available in the archive, and say that it can be restored.
The archive mutation MUST fire only after confirmation. Archive controls MUST use
the neutral tone; the destructive tone is reserved for deletion. Restoring from
the archive needs no confirmation.

#### Scenario: An admin archives a period from the list

- **WHEN** an admin activates Archive on a published period
- **THEN** a confirmation names that period and no mutation has fired
- **AND** confirming fires the archive mutation once for that period

#### Scenario: A head archives the open report

- **WHEN** a head activates Archive on the report page and cancels
- **THEN** no mutation fires and focus returns to the Archive control
