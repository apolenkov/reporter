## MODIFIED Requirements

### Requirement: The review-acknowledge control sits within the publish-and-lock flow

The review-acknowledge control MUST be presented, for a publish-capable reviewer
(head/admin) on a live (non-published) period, within the Publish action
cluster on the report header line — not as a separate standalone band above the
report body — so "review → acknowledge → publish & lock" reads as one
sequence. A leadership viewer has no publish cluster to host the control, so for
a viewer the same per-group control renders as a band inside the report body.
The control is
`apps/web/src/features/review/ui/review-acknowledge-bar/review-acknowledge-bar.tsx`, rendered by
`apps/web/src/features/report-pages/ui/weekly/weekly-report-content/weekly-report-page-content.tsx` via
`AcknowledgeSurface`. Placement MUST NOT turn
acknowledgement into a publish precondition: Publish MUST remain available
regardless of whether the reviewer has acknowledged. The acknowledge action stays a
per-group acknowledge, and the head/admin "Seen by" roster still renders. Every
per-group acknowledgement action MUST also include a stable human-readable group
label in its visible text and accessible name. Two actions for different groups
MUST NOT render as indistinguishable `Acknowledge` buttons.

#### Scenario: the acknowledge control renders in the publish cluster

- **WHEN** a head opens a live (non-published) period on the report surface
- **THEN** the Acknowledge control renders within the Publish action
  cluster on the header line
- **AND** no separate acknowledgement band renders above the report body
- **AND** a viewer opening the same live report sees the per-group control as a
  band inside the report body

#### Scenario: acknowledgement does not gate publish

- **WHEN** a head has not acknowledged and opens the Publish action
- **THEN** Publish is still available and can be used
- **AND** publishing does not require acknowledging first

#### Scenario: acknowledgement updates the target group

- **WHEN** a head acknowledges a group from the publish cluster
- **THEN** the per-group acknowledgement is recorded and the head/admin "Seen by"
  roster updates

#### Scenario: multi-group viewer can identify each acknowledgement target

- **WHEN** a viewer with access to two groups opens a live report
- **THEN** each per-group acknowledgement control visibly names its target group
- **AND** each control has a distinct accessible name
