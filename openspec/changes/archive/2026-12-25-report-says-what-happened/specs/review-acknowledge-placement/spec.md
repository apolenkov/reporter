## REMOVED Requirements

### Requirement: The review-acknowledge control sits within the publish-and-lock flow

**Reason**: The acknowledgement controls now follow the report content for every role instead of sitting in the publish cluster.

**Migration**: "Acknowledgement controls follow the report content".

## ADDED Requirements

### Requirement: Acknowledgement controls follow the report content

The review-acknowledge control MUST render after the report content for every
role, never as a separate band above the report body and never in the publish
cluster or header document-action group. The control is
`apps/web/src/features/review/ui/review-acknowledge-bar/review-acknowledge-bar.tsx`,
rendered by
`apps/web/src/features/report-pages/ui/weekly/weekly-report-content/weekly-report-content.tsx`
via `AcknowledgeSurface`. Placement MUST NOT turn acknowledgement into a publish
precondition: Publish & lock MUST remain available regardless of whether the
reviewer has acknowledged. The acknowledge action stays a per-group acknowledge,
and the head/admin "Seen by" roster still renders. Every per-group acknowledgement
action MUST include a stable human-readable group label in its visible text and
accessible name. Two actions for different groups MUST NOT render as
indistinguishable buttons. The action label MUST read "Mark as read" and after
acknowledgement "Read" (Russian: "Отметить прочитанным" and "Прочитано").

#### Scenario: the acknowledge control renders after the report content

- **WHEN** a head or viewer opens a live (non-published) period on the report surface
- **THEN** the acknowledgement control renders after the report content
- **AND** no acknowledgement control renders in the header action group or above the report body

#### Scenario: acknowledgement does not gate publish

- **WHEN** a head has not acknowledged and opens the Publish & lock action
- **THEN** Publish & lock is still available and can be used
- **AND** publishing does not require acknowledging first

#### Scenario: acknowledgement updates the target group

- **WHEN** a head acknowledges a group
- **THEN** the per-group acknowledgement is recorded and the head/admin "Seen by" roster updates

#### Scenario: multi-group viewer can identify each acknowledgement target

- **WHEN** a viewer with access to two groups opens a live report
- **THEN** each per-group acknowledgement control visibly names its target group
- **AND** each control has a distinct accessible name
