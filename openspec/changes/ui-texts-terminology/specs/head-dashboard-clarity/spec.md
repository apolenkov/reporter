## RENAMED Requirements

- FROM: `### Requirement: The Period Summary table fits its container without horizontal scroll`
- TO: `### Requirement: The Review queue table fits its container without horizontal scroll`
- FROM: `### Requirement: Every content-bearing Period Summary row drills into the focused report`
- TO: `### Requirement: Every content-bearing Review queue row drills into the focused report`
- FROM: `### Requirement: Period Summary is the single canonical per-lead action queue`
- TO: `### Requirement: Review queue is the single canonical per-lead action queue`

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

### Requirement: The Review queue table fits its container without horizontal scroll

The `LeadSummaryTable` surface labeled "Review queue" MUST become a vertical
expandable per-lead action queue, not a ruled multi-column table, and MUST fit
its card container without horizontal scrolling. Each collapsed row MUST carry
identity, role, submission/review state, freshness, compact content/attention
summary, and the currently primary contextual action. Expanding a row MUST
reveal product/activity content counts, recent edit/submission detail, review
state, and all currently valid secondary actions without rendering the full
report body. Rows MUST order by action need, with a stable name tie-break, and
controls MUST never be clipped.

#### Scenario: the queue prioritizes work needing action

- **WHEN** the period contains a requested-changes row, a reviewable submission, a stale draft, an active draft, and an approved/completed row
- **THEN** the action-needed rows sort ahead of active and completed rows according to the documented queue priority
- **AND** equal-priority rows remain name-stable

#### Scenario: a lead row expands

- **WHEN** the head activates a row's expansion control
- **THEN** the control exposes accurate `aria-expanded` and `aria-controls`
- **AND** freshness, content detail, review state, and valid secondary actions become reachable without navigating away

#### Scenario: the queue fits standard and narrow widths

- **WHEN** the Review queue renders at standard desktop, tablet, or phone width
- **THEN** it uses stacked/compact responsive rows with no horizontal scrollbar
- **AND** action controls remain fully visible and keyboard reachable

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

### Requirement: Every content-bearing Review queue row drills into the focused report

The head dashboard Review queue queue MUST expose its current Open or Review action for every row with report content, whether the section is draft or submitted. The action MUST target that lead's focused live report. Open MUST retain the ordinary Read entry; Review MUST add explicit review intent and Leads scope. A row with no content MUST NOT expose an Open action.

#### Scenario: Draft content opens the focused live report

- **WHEN** a draft activity row has at least one item, risk, decision, or priority
- **THEN** the row links to `/head/report/[reportId]?authorId=[leadId]` without review intent
- **AND** its draft status remains visibly labeled

#### Scenario: Submitted content remains linked

- **WHEN** a submitted activity row has report content
- **THEN** its Open action retains the same focused live-report target without review intent
- **AND** its eligible Review action targets `/head/report/[reportId]?authorId=[leadId]&scope=lead&review=1`
- **AND** both expose the standard keyboard focus and link affordances

#### Scenario: Truly empty row is inert

- **WHEN** an activity row has zero items, risks, decisions, and priorities
- **THEN** the row renders no report link
- **AND** it communicates that the lead has no report content yet

#### Scenario: A submitted section is reviewable

- **WHEN** a content-bearing submitted row has current review capability in a non-published, non-archived period and Head activates Review
- **THEN** the focused report opens directly in eligible Review rather than requiring a second mode activation
- **AND** Request changes and Revoke remain distinct actions with their existing confirmation, reason and capability gates

### Requirement: Review queue is the single canonical per-lead action queue

The head dashboard MUST render each period lead exactly once in Review queue
and MUST NOT render a separate Section Review roster or another submission roster
after their unique signals and actions are represented in the queue.

#### Scenario: Review and activity data exist for one lead

- **WHEN** a lead has content freshness, a submitted section, and a review verdict/action
- **THEN** one Review queue row combines those signals
- **AND** the lead's name is not repeated in standalone Submission Activity or Review rosters

### Requirement: Queue actions are contextual and reuse existing gates

Each Review queue row MUST offer only actions valid for its current state and
server-provided capabilities: Open for content-bearing drafts/submissions, Remind
only when an active reminder rule permits it, Review and Request changes only
when review capability permits, and Revoke only for a submitted section in a
non-published period.

#### Scenario: A draft lead has content

- **WHEN** a draft row has content and reminders are enabled
- **THEN** Open and Remind are available
- **AND** Review, Request changes, and Revoke are not presented as valid actions

#### Scenario: A submitted section is reviewable

- **WHEN** a submitted row has `canReview` in a non-published period
- **THEN** Review and Request changes are available through the existing review flow
- **AND** Revoke remains a distinct explicit rollback action

#### Scenario: A period is published

- **WHEN** the queue displays a published period
- **THEN** mutation actions that require an editable period are absent or disabled according to existing server capability fields

### Requirement: The per-lead Remind button is gated by an active reminder rule

The per-lead `RemindLeadButton` inside `LeadSummaryTable` MUST be offered only
when the weekly report exposes an exact `activeDeadlineReminderRuleId` — the
same non-null `ruleId` predicate the `AlertBar` honors. When no current
sendable deadline rule covers the period, the table MUST NOT offer a Remind
action that would dispatch nothing. An escalation rule alone never enables
this control.

#### Scenario: no active reminder rule

- **WHEN** the head opens `/head/dashboard` and
  `activeDeadlineReminderRuleId` is null
- **THEN** the Review queue table offers no per-lead Remind action

#### Scenario: an active reminder rule covers the period

- **WHEN** the head opens `/head/dashboard`, an exact
  `activeDeadlineReminderRuleId` is present, and a lead row is in draft
- **THEN** that row offers a Remind action
- **AND** the mutation submits that exact rule id
- **AND** activating it dispatches at least one reminder (not
  `reason: "no-active-rule"`)
