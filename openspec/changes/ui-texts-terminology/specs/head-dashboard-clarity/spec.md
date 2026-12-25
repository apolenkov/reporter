## MODIFIED Requirements

### Requirement: The live activity feed renders exactly once on the dashboard

The head dashboard (`/head/dashboard`, `DashboardPage`) MUST represent lead
submission/edit freshness exactly once in the canonical Review queue queue. A
standalone per-lead activity roster or any second card that re-renders the same
lead activity feed MUST NOT appear. Non-lead operational events MAY remain in a
collapsed event feed only when they are not another lead roster.

#### Scenario: the head opens the dashboard

- **WHEN** the head opens `/head/dashboard` with an active period
- **THEN** each lead's latest submission/edit freshness appears in that lead's Review queue queue row/detail
- **AND** no separate Submission Activity lead roster appears

### Requirement: Repeated controls carry unique accessible names

Controls repeated per lead or per record MUST have unique accessible names
that begin with the visible text (WCAG 2.5.3): the Review queue expansion
control ("Details for <lead>" / "Less details for <lead>"), its "Request
changes from <lead>" action, the per-lead Remind control, the per-lead Revoke
control, and each record's review-comment submit button ("Comment on <record
excerpt>"). When a control's visible label changes to a transient state
(such as Remind's "Queued" or "Retry"), its accessible name MUST track the
current visible label, still prefixed by it.

#### Scenario: Two leads and two records are distinguishable by name

- **WHEN** the Review queue lists two leads or a review page lists two
  records with comment composers
- **THEN** no two of these buttons share an accessible name

#### Scenario: A transient Remind state keeps the name in sync

- **WHEN** the head activates a lead's Remind control and the visible label
  changes to a confirmation or retry label
- **THEN** the accessible name begins with that new visible label followed by
  the lead name
- **AND** the existing live feedback message and its timing remain unchanged
