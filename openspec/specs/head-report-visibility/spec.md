# head-report-visibility Specification

## Purpose

Let heads reach live draft content before submission in the edit/dashboard
surface while defaulting it to submitted work and retaining submission as the
gate for publish and rollback actions.

## Requirements

### Requirement: The head can reveal live draft content regardless of submission

The head edit/dashboard surface for a live current period MUST default to submitted-only,
but every authorized draft section MUST remain reachable through the explicit
draft-hidden signal and `Show all` action. Submission status MUST NOT remove a
draft from the head's authorized read model. The no-content empty state MUST
render only when the report has no section content at all, not merely when the
submitted count is zero. Its copy MUST distinguish absent content from absent
submissions and MUST NOT claim no submissions when a submitted section exists.
Slide mode is outside this presentation requirement.

#### Scenario: a draft risk shares a product with a submitted section

- **GIVEN** one draft risk and one submitted contribution target the same product
- **WHEN** the head views the submitted-only Sections body
- **THEN** the draft risk is absent as both a record and a derived signal
- **AND** genuine submitted blocked and unresolved-risk signals and submitted
  unbacked marks remain eligible
- **AND** the Portfolio Overview still reflects the full authorized report
- **AND** activating `Show all` renders the draft risk exactly once

#### Scenario: a submitted risk floors its product to red

- **GIVEN** a submitted section owns a product whose stored status is green
- **AND** a blocked risk covers one of that section's owned product stages
- **WHEN** the head views the submitted-only Sections body
- **THEN** the canonical submitted projection keeps the product red alongside the
  product-parented risk signals

#### Scenario: the full-report red representative belongs to a draft co-owner

- **GIVEN** a draft section and a submitted section both mark the same product red
  without a covering risk
- **AND** full-report deduplication attributed the mark to the draft lead
- **WHEN** the head views the submitted-only Sections body in Product or Leads
  scope
- **THEN** the unbacked mark is re-derived from the submitted section and remains
  visible beside the product status

#### Scenario: a draft co-owner has worse health than a submitted co-owner

- **GIVEN** a draft contribution with a blocked risk and a submitted green
  contribution target the same product
- **WHEN** the head views the submitted-only Sections body in Product scope
- **THEN** the Product header is on track and names only the submitted lead
- **AND** the Portfolio Overview remains blocked and retains both leads

#### Scenario: head opens a report with drafts and zero submissions

- **WHEN** the head opens a live report where leads have draft content but no
  section is yet submitted (`Live · 0/N Submitted`)
- **THEN** the default submitted-only view shows a draft-hidden signal rather than
  the empty state
- **AND** activating `Show all` reveals the current draft content of each section
- **AND** the no-content empty state is not shown

#### Scenario: head opens a report with no content at all

- **WHEN** the head opens a live report where no section has any content
- **THEN** the empty state identifies that there is no report content

#### Scenario: an empty submitted section remains a submission

- **WHEN** a live report has one submitted section and no section content
- **THEN** its empty state says that submitted sections contain no report content
- **AND** the header retains the submitted count and Publish remains enabled
- **AND** no message claims that leads have not submitted their sections

#### Scenario: A red-only draft co-owner is not the global representative

- **GIVEN** submitted and draft sections co-own a red product and the draft has no record content
- **WHEN** the submitted section is the full-report red representative and the head views Leads
- **THEN** the draft-hidden signal includes that draft section
- **AND** Show all reveals its own expandable product panel without copying the other author's attention text
- **AND** the same panel delivery holds when representative order is reversed
- **AND** the full report retains exactly one global product-red callout

### Requirement: Submission gates publish and rollback, not authorization to access drafts

Section submission MUST gate only the publish precondition and the
review/rollback affordance, never authorization to access drafts. The default
submitted-only presentation MAY hide drafts until `Show all`. The `Publish & lock` action MUST
stay disabled until at least one section is submitted, and its disabled label
(`Nothing to publish`) MUST reflect that publish precondition - NOT the absence
of on-screen content. The `Live - X/Y Submitted` badge MUST continue to report
the submitted count. In the consolidated report, per-section verdict controls
MUST be present only for submitted sections carrying review capability, and the
Read/Review mode toggle MUST be present only when at least one such section
exists. A review capability on a draft section MUST NOT expose verdict actions.

#### Scenario: drafts reachable but publish still gated

- **WHEN** the head views a live report with draft content and zero
  submitted sections
- **THEN** the draft-hidden signal is visible and `Show all` reveals the draft content
- **AND** `Publish & lock` is disabled with the `Nothing to publish` label
- **AND** the `Live - 0/N Submitted` badge still shows the submitted count

#### Scenario: one section submitted enables publish

- **WHEN** at least one section is submitted
- **THEN** `Publish & lock` becomes available
- **AND** the head can review and roll back (reopen) submitted sections

#### Scenario: draft reviewer capability does not expose verdict actions

- **WHEN** a consolidated report contains a draft section whose server-provided `canReview` capability is true and no submitted reviewable section
- **THEN** the draft content remains reachable through `Show all`
- **AND** the Read/Review mode toggle is absent
- **AND** `Approve` and `Request changes` are not presented for that draft section

#### Scenario: mixed draft and submitted sections keep only submitted verdict controls

- **WHEN** a consolidated report contains both draft and submitted sections with review capability
- **THEN** the Read/Review mode toggle is available
- **AND** verdict controls are rendered only for the submitted sections
- **AND** draft content remains reachable through `Show all` without verdict controls

### Requirement: Consolidated report labels reflect its lifecycle

The report header MUST display Archived when the report is archived, Published
when its period status is published and it is not archived, and Live otherwise.
The submission ratio MUST remain visible for each lifecycle. Label selection
MUST NOT change report lifecycle or publish eligibility.

#### Scenario: Published report is not labeled Live

- **WHEN** the report is published and not archived
- **THEN** the header shows Published alongside its submission ratio

#### Scenario: Archived label takes precedence

- **WHEN** the report is archived, including a previously published report
- **THEN** the header shows Archived alongside its submission ratio

### Requirement: Head period history projects only a matching live report envelope

The head report's `PeriodNavigator` history MUST use live period dates,
archive status and lifecycle state only when the live payload's `reportId`
matches the history entry's report identity. A displayed route resolving to
another report MUST NOT overwrite that entry's frozen envelope. The Current
marker MUST identify the actual active report, independently of the displayed
route.

#### Scenario: A reopened report updates its own frozen history envelope

- **GIVEN** a compiled history entry for a previously published report
- **AND** the matching live report was reopened and its period dates changed
- **WHEN** the head's period history is derived
- **THEN** that report uses its live dates, archive flag and open lifecycle
- **AND** its Current marker follows the actual active report identity

#### Scenario: A displayed route returns a different report

- **GIVEN** history contains report A with frozen period dates
- **AND** the displayed route addresses A but its payload describes report B
- **WHEN** the head's period history is derived
- **THEN** A retains its frozen dates and archive status
- **AND** A's lifecycle comes from its own archived or reopened history state
- **AND** B's live envelope is not projected onto A

#### Scenario: A scheduled displayed report does not steal the Current marker

- **GIVEN** an open active report and a different displayed scheduled report
- **WHEN** the head's period history is derived
- **THEN** only the actual active report is marked Current
- **AND** the displayed scheduled report retains its scheduled lifecycle

### Requirement: Accessible draft-hidden signal in report review

The draft-hidden signal MUST keep a polite live region (`role="status"`, `aria-live="polite"`) mounted while the section filter is shown in review, and MUST render only its notice text conditionally inside that region, so that a draft-hidden notice arriving after a filter switch is announced. The `Show all` action MUST stay outside the live region and MUST expose contextual naming (`aria-label="Show all sections including drafts"`).

#### Scenario: head opens a report with drafts and zero submissions

- **WHEN** the head opens a live report where leads have draft content but no section is yet submitted (`Live · 0/N Submitted`)
- **THEN** the live region is already in the DOM before the filter is switched, and it gains the draft-hidden notice text when the default submitted-only view hides drafts
- **AND** the no-content empty state is not shown
- **AND** activating `Show all` reveals the current draft content of each section

### Requirement: An unpinned report entry resolves the current active identity

An initial unpinned weekly-report visit MUST resolve the current active report before pinning its report ID. A cached identity from a previous visit MUST NOT itself authorize that redirect. An explicitly selected report MUST retain its existing selection and background-refresh behavior.

#### Scenario: A different report becomes active between visits

- **GIVEN** a prior visit cached active report A and an administrator subsequently activates report B
- **WHEN** the user returns through the unpinned report entry while A is still cached
- **THEN** the entry waits for current active resolution and pins B
- **AND** it does not redirect to cached A before resolution

#### Scenario: Active resolution is paused offline

- **GIVEN** a former active report is cached and the current active request is paused offline
- **WHEN** the user opens the unpinned report entry
- **THEN** no cached report ID is pinned as current before a successful current resolution

### Requirement: The publish and reopen focus hand-off MUST NOT take focus the reviewer moved

After a successful Publish & lock or Reopen period, the control that replaces it
MUST receive focus only while focus is still dropped (on the document body or
nowhere). If the reviewer has placed focus on another control before the
status change arrives, that control MUST keep focus.

#### Scenario: Focus moved while the published status is pending

- **WHEN** a reviewer confirms Publish & lock, then moves focus to another
  control before the period shows as published
- **THEN** that control keeps focus when Reopen period appears

#### Scenario: Focus moved while the reopened status is pending

- **WHEN** a reviewer confirms Reopen period, then moves focus to another
  control before the period shows as open
- **THEN** that control keeps focus when Publish & lock appears

#### Scenario: Focus is still dropped

- **WHEN** nothing else took focus after the confirmation
- **THEN** the replacing control receives focus as before

### Requirement: Publish confirmation expires with eligibility

An open publish confirmation that has not been sent MUST expire when submission eligibility becomes false, and keyboard focus MUST return to the publish control. That control MUST stay focusable while publication is not eligible, MUST expose `aria-disabled="true"` and MUST NOT open the confirmation. Restoring eligibility MUST NOT reopen confirmation without a fresh activation. The existing confirmation guard MUST remain. After the head confirms, the confirmation MUST stay open until the server answers; losing eligibility or a publication by someone else while that request is in flight MUST NOT close it or send a second request. A refusal MUST stay readable until the head closes the confirmation, and Retry MUST be unavailable when nothing is left to publish.

#### Scenario: Submission eligibility is lost and restored

- **GIVEN** a head opened publish confirmation while publication was eligible
- **WHEN** the submitted count removes eligibility and later restores it
- **THEN** confirmation remains closed until a fresh opener activation
- **AND** losing eligibility emits no publish mutation

#### Scenario: Focus returns when eligibility is lost

- **GIVEN** keyboard focus is inside an open publish confirmation that was not sent
- **WHEN** the submitted count removes eligibility
- **THEN** the confirmation closes and the publish control has focus
- **AND** activating that control opens nothing while publication is not eligible

#### Scenario: Eligibility is lost while the request is in flight

- **GIVEN** the head confirmed and the server has not answered
- **WHEN** the submitted count removes eligibility
- **THEN** the confirmation stays open with its pending state until the answer
- **AND** exactly one publish request was sent

#### Scenario: Someone else published before the answer

- **GIVEN** the head confirmed and the server has not answered
- **WHEN** the report becomes published by someone else and the head's request is refused
- **THEN** the confirmation stays open with the reason and an unavailable Retry
- **AND** closing it moves focus to the reopen control

### Requirement: A published report without section content shows the no-content empty state

The weekly report surface MUST render the no-content empty state for a published
report whose sections have no content at all, the same as for a live report.
The Portfolio Overview MUST NOT render an empty grid in place of that state. The
empty state copy MUST follow the same rule as the live case: it distinguishes
absent content from absent submissions.

#### Scenario: published report with no content shows the empty state

- **GIVEN** a published report whose read model has no product content and no
  activity content
- **WHEN** a viewer opens the weekly report
- **THEN** the no-content empty state is shown
- **AND** no empty Portfolio Overview grid is rendered

#### Scenario: published report with content is unchanged

- **GIVEN** a published report with at least one product or activity content item
- **WHEN** a viewer opens the weekly report
- **THEN** the no-content empty state is not shown
- **AND** the Sections body and Portfolio Overview render as before

### Requirement: The live Portfolio Overview lists every delivered product

The live Portfolio Overview MUST contain every active product owned by the
reader's groups and every product that a delivered section owns or references.
The delivered sections are the ones the reader's group scope already admits; the
overview MUST NOT read further sections or products to build this list. A product
owned by a group other than the group of every delivered section that owns it MUST
be labeled as another group's product. A product found in no delivered section and
outside the reader's groups MUST NOT appear.

#### Scenario: A lead reports on another group's product

- **GIVEN** a delivered section owns a blocked product whose owner is another group
- **WHEN** the head opens the live report
- **THEN** the Portfolio Overview lists that product as blocked
- **AND** the tile says that the product belongs to another group

#### Scenario: A foreign section stays outside the overview

- **GIVEN** a lead of another group reports on that group's product
- **WHEN** a head without access to that group opens the live report
- **THEN** neither the section nor its product appears in the response

### Requirement: An overview tile discloses what drafts add to its status

On a live report under review, a Portfolio Overview tile with content MUST state
the status that submitted sections alone give its product when it differs from the
shown status, and MUST say that the product appears in drafts only when no
submitted section reports on it. The tile keeps the status over all sections. A
tile whose status is the same without drafts MUST NOT carry a note. The Sections
filter MUST NOT change the note.

#### Scenario: A draft blocks a product that is on track in submitted sections

- **GIVEN** a submitted section reports a product on track and a draft blocks it
- **WHEN** the head opens the live report
- **THEN** the tile reads Blocked
- **AND** the tile says that submitted sections alone give On track

#### Scenario: Only a draft reports on a product

- **WHEN** no submitted section reports on a product with draft content
- **THEN** its tile says that the product appears in drafts only
