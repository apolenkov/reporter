## MODIFIED Requirements

### Requirement: Submission gates publish and rollback, not authorization to access drafts

Section submission MUST gate only the publish precondition and the
review/rollback affordance, never authorization to access drafts. The default
submitted-only presentation MAY hide drafts until `Show all`. The `Publish` action MUST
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
- **AND** `Publish` is disabled with the `Nothing to publish` label
- **AND** the `Live - 0/N Submitted` badge still shows the submitted count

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

### Requirement: The publish and reopen focus hand-off MUST NOT take focus the reviewer moved

After a successful Publish or Reopen period, the control that replaces it
MUST receive focus only while focus is still dropped (on the document body or
nowhere). If the reviewer has placed focus on another control before the
status change arrives, that control MUST keep focus.

#### Scenario: Focus moved while the published status is pending

- **WHEN** a reviewer confirms Publish, then moves focus to another
  control before the period shows as published
- **THEN** that control keeps focus when Reopen period appears

#### Scenario: Focus moved while the reopened status is pending

- **WHEN** a reviewer confirms Reopen period, then moves focus to another
  control before the period shows as open
- **THEN** that control keeps focus when Publish appears

#### Scenario: Focus is still dropped

- **WHEN** nothing else took focus after the confirmation
- **THEN** the replacing control receives focus as before
