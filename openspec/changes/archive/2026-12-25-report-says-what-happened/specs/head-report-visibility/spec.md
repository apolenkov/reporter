## MODIFIED Requirements

### Requirement: Consolidated report labels reflect its lifecycle

The report header MUST display Archived when the report is archived, Published when its period status is published and it is not archived, and Live otherwise. A live report MUST state its readiness in one phrase: "Live · X of Y reporters submitted. Data may still change" (Russian: "В работе · отправили X из Y лидов. Данные ещё изменятся"). The submission ratio MUST remain visible for each lifecycle; a published or archived report keeps its lifecycle label and submission ratio. When the report read model provides approved and reopen-request totals, they MUST follow the submission ratio inside the same phrase: "Live · X of Y reporters submitted · approved N sections · reopen requests N. Data may still change". The read-only viewer surface MUST name a reopened period in that phrase: "Reopened · X of Y reporters submitted. Data may still change" (Russian: "Открыт заново · отправили X из Y лидов. Данные ещё изменятся"). Label selection MUST NOT change report lifecycle or publish eligibility.

#### Scenario: Published report is not labeled Live

- **WHEN** the report is published and not archived
- **THEN** the header shows Published alongside its submission ratio

#### Scenario: Archived label takes precedence

- **WHEN** the report is archived, including a previously published report
- **THEN** the header shows Archived alongside its submission ratio

#### Scenario: Live report shows one readiness phrase

- **WHEN** a live report has 5 of 10 sections submitted
- **THEN** the header shows "Live · 5 of 10 reporters submitted. Data may still change"
- **AND** no separate working banner or draft/reopened badge is shown

#### Scenario: Viewer reads a reopened report

- **WHEN** a viewer opens a reopened report with 5 of 10 sections submitted
- **THEN** the header shows "Reopened · 5 of 10 reporters submitted. Data may still change"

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
- **AND** activating `Show all` renders exactly one record of the draft risk
- **AND** the closed product row MAY quote that risk as its essence line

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
- **AND** the Portfolio Overview remains blocked and says what submitted sections alone give
- **AND** `Show all` returns both leads to the Product header

#### Scenario: head opens a report with drafts and zero submissions

- **WHEN** the head opens a live report where leads have draft content but no
  section is yet submitted (`Live · 0 of N reporters submitted`)
- **THEN** the default submitted-only view shows a draft-hidden signal rather than
  the empty state
- **AND** activating `Show all` reveals the current draft content of each section
- **AND** the no-content empty state is not shown

#### Scenario: head opens a report with no content at all

- **WHEN** the head opens a live report where no section has any content
- **THEN** the empty state identifies that there is no report content
- **AND** the read mark stays available after the empty state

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
submitted-only presentation MAY hide drafts until `Show all`. The `Publish` action MUST
stay disabled until at least one section is submitted, and its disabled label
(`Nothing to publish`) MUST reflect that publish precondition - NOT the absence
of on-screen content. The `Live · X of Y reporters submitted` phrase MUST continue to report
the submitted count. In the consolidated report, per-section verdict controls
MUST be present only for submitted sections carrying review capability, and the
Read/Review mode toggle MUST be present only when at least one such section
exists. A review capability on a draft section MUST NOT expose verdict actions.

#### Scenario: drafts reachable but publish still gated

- **WHEN** the head views a live report with draft content and zero
  submitted sections
- **THEN** the draft-hidden signal is visible and `Show all` reveals the draft content
- **AND** `Publish` is disabled with the `Nothing to publish` label
- **AND** the `Live · 0 of N reporters submitted` phrase still shows the submitted count

#### Scenario: one section submitted enables publish

- **WHEN** at least one section is submitted
- **THEN** `Publish` becomes available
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
