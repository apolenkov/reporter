# head-dashboard-clarity Specification

## Purpose

Keep the head dashboard focused on triage and action through one live activity feed, compact period summaries, actionable reminder states, and deduplicated product-grouped risks.

## Requirements

### Requirement: The live activity feed renders exactly once on the dashboard

The head dashboard (`/head/dashboard`, `DashboardPage`) MUST represent lead
submission/edit freshness exactly once in the canonical Period Summary queue. A
standalone per-lead activity roster or any second card that re-renders the same
lead activity feed MUST NOT appear. Non-lead operational events MAY remain in a
collapsed event feed only when they are not another lead roster.

#### Scenario: the head opens the dashboard

- **WHEN** the head opens `/head/dashboard` with an active period
- **THEN** each lead's latest submission/edit freshness appears in that lead's Period Summary queue row/detail
- **AND** no separate Submission Activity lead roster appears

### Requirement: The Period Summary table fits its container without horizontal scroll

The `LeadSummaryTable` surface labeled "Period Summary" MUST become a vertical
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

- **WHEN** the Period Summary renders at standard desktop, tablet, or phone width
- **THEN** it uses stacked/compact responsive rows with no horizontal scrollbar
- **AND** action controls remain fully visible and keyboard reachable

### Requirement: Repeated controls carry unique accessible names

Controls repeated per lead or per record MUST have unique accessible names
that begin with the visible text (WCAG 2.5.3): the Period Summary expansion
control ("Details for <lead>" / "Less details for <lead>"), its "Request
changes from <lead>" action, the per-lead Remind control, the per-lead Revoke
control, and each record's review-comment submit button ("Comment on <record
excerpt>"). When a control's visible label changes to a transient state
(such as Remind's "Queued" or "Retry"), its accessible name MUST track the
current visible label, still prefixed by it.

#### Scenario: Two leads and two records are distinguishable by name

- **WHEN** the Period Summary lists two leads or a review page lists two
  records with comment composers
- **THEN** no two of these buttons share an accessible name

#### Scenario: A transient Remind state keeps the name in sync

- **WHEN** the head activates a lead's Remind control and the visible label
  changes to a confirmation or retry label
- **THEN** the accessible name begins with that new visible label followed by
  the lead name
- **AND** the existing live feedback message and its timing remain unchanged

### Requirement: Every content-bearing Period Summary row drills into the focused report

The head dashboard Period Summary queue MUST expose its current Open or Review action for every row with report content, whether the section is draft or submitted. The action MUST target that lead's focused live report. Open MUST retain the ordinary Read entry; Review MUST add explicit review intent and Leads scope. A row with no content MUST NOT expose an Open action.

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

### Requirement: Period Summary is the single canonical per-lead action queue

The head dashboard MUST render each period lead exactly once in Period Summary
and MUST NOT render a separate Section Review roster or another submission roster
after their unique signals and actions are represented in the queue.

#### Scenario: Review and activity data exist for one lead

- **WHEN** a lead has content freshness, a submitted section, and a review verdict/action
- **THEN** one Period Summary row combines those signals
- **AND** the lead's name is not repeated in standalone Submission Activity or Review rosters

### Requirement: Queue actions are contextual and reuse existing gates

Each Period Summary row MUST offer only actions valid for its current state and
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

### Requirement: Revoke all is secondary to per-lead queue actions

The dashboard MUST place Revoke all in a secondary bulk/destructive action area
rather than the primary page-header action slot, while preserving its
confirmation, count, authorization, and mutation behavior.

#### Scenario: Submitted leads exist

- **WHEN** Revoke all is available
- **THEN** normal per-lead queue actions remain visually primary
- **AND** invoking the secondary bulk action still requires the existing destructive confirmation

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
- **THEN** the Period Summary table offers no per-lead Remind action

#### Scenario: an active reminder rule covers the period

- **WHEN** the head opens `/head/dashboard`, an exact
  `activeDeadlineReminderRuleId` is present, and a lead row is in draft
- **THEN** that row offers a Remind action
- **AND** the mutation submits that exact rule id
- **AND** activating it dispatches at least one reminder (not
  `reason: "no-active-rule"`)

### Requirement: The Blocked & At Risk dashboard block is collapsed by default

The `BlockedAtRiskTable` block on the head dashboard MUST start collapsed,
since the same blocked / at-risk content is reachable in the report below; it
stays an on-demand fast-triage peek the head expands rather than a
permanently expanded block claiming vertical space. It MUST remain expandable
when it has issues. While collapsed, its issue content MUST be excluded from
keyboard focus order and the accessibility tree (for example via `inert` and
`aria-hidden`), not merely clipped visually.

#### Scenario: the head opens the dashboard with blocked/at-risk issues present

- **WHEN** the head opens `/head/dashboard` and there are blocked or at-risk
  items
- **THEN** the Blocked & At Risk block renders collapsed (its trigger reports
  `aria-expanded="false"`)
- **AND** activating the trigger expands it to reveal the issue rows

#### Scenario: collapsed content is unreachable

- **WHEN** the Blocked & At Risk block is collapsed
- **THEN** its issue rows are not reachable by keyboard tab order
- **AND** they are not exposed to assistive technology until the trigger
  expands the block

### Requirement: The Blocked & At Risk issues are grouped into per-product cards

The expanded `BlockedAtRiskTable` MUST cluster its issues into one card per
product, in the report `ProductAccordion` idiom, so a product carrying several
issues shows its name once instead of repeating it on every row. Each product
card header MUST carry an avatar, the product name, a worst-severity status dot
(blocked / at-risk), and the line of contributing assignees. Each issue row MUST
show a left status rail (red for blocked, amber for at-risk), a
stage-over-assignee gutter, the issue description, and a Blocked / At risk badge
— the same row vocabulary the report accordion uses. Product cards MUST preserve
the first-appearance order of the source data, and the trigger's issue count
MUST remain the total across all cards. Each admitted risk occurrence MUST remain a distinct row during list updates even when its displayed fields match another row. Product avatars MUST use the same canonical name-to-initials owner as report accordions.

#### Scenario: a product with several issues shows its name once

- **WHEN** the head expands the Blocked & At Risk block and one product has more
  than one blocked or at-risk issue
- **THEN** that product name appears once in a single product-card header above
  its issue rows
- **AND** each issue row under it shows its own stage, assignee, and description
  without repeating the product name

#### Scenario: each product card reads in the report accordion idiom

- **WHEN** the head views an expanded product card
- **THEN** its header shows an avatar, the product name, a status dot, and the
  contributing assignees
- **AND** each issue row shows a status rail, a stage-over-assignee gutter, the
  description, and a Blocked / At risk badge

#### Scenario: Two admitted risks have identical display fields

- **WHEN** a product has two distinct risks with identical displayed fields and the list is updated
- **THEN** both occurrences remain separate rows without duplicate React keys
- **AND** occurrence removal and re-addition preserve the actual row count

#### Scenario: The product has one word or an astral character

- **WHEN** the product name is Billing, Marketing Portal or starts with an emoji
- **THEN** its dashboard avatar agrees with the canonical report avatar

### Requirement: Dashboard surfaces MUST NOT present placeholder state as live data

The head dashboard SHALL only render loading affordances and KPI values that
correspond to real, currently-queryable state; any client-side script or
component that relies on a DOM marker MUST query a marker that some
component actually renders, and any metric with no backing data source MUST
be omitted rather than presented as a fabricated number or a constant
placeholder.

#### Scenario: bfcache-recovery script detects a real loading marker

- **WHEN** the head dashboard is restored from the browser back-forward
  cache while a panel (kpi, leads, or blocked) is still loading
- **THEN** the dashboard root renders a DOM marker reflecting that loading
  state
- **AND** the bfcache-recovery script's selector matches that marker and
  triggers a reload

#### Scenario: bfcache-recovery script is a no-op once loading completes

- **WHEN** the head dashboard is restored from the browser back-forward
  cache after all panels have finished loading
- **THEN** no loading marker is present in the DOM
- **AND** the bfcache-recovery script does not reload the page

#### Scenario: no last-week submission comparison without backing data

- **WHEN** the dashboard KPI strip is built from a `WeeklyReportReadModel`
  that has no prior-period submission data
- **THEN** the KPI card does not render a numeric "Last week 0/0" comparison
- **AND** it renders no last-week text at all, neither a number nor a
  placeholder constant

### Requirement: The dashboard states unbacked marks apart from issues

The Blocked & At Risk list and the Risks & Blockers counts MUST contain only issues
backed by a recorded risk. The Risks & Blockers card MUST state the number of
products marked without a risk as a separate number when it is not zero, also in its
accessible name. A product card in the list whose product also carries an unbacked
mark MUST show the note under its name. A Period Summary row MUST state how many
products of that lead's own section carry an unbacked mark, and its details MUST
name each of them with the note, because the list of issues leaves out a product that
is only marked.

#### Scenario: A product is only marked red

- **WHEN** a product is marked red and no risk is recorded for it
- **THEN** the list has no row for it and the blocked and at-risk counts stay the same
- **AND** the card says that one product is marked without a risk
- **AND** the details of the lead who marked it name the product with the note

### Requirement: The risk card names what it counts

The Risks & Blockers card MUST name its unit as issues, the unit of the Blocked &
At Risk list, and MUST state how many products they belong to. When any counted
section is a draft, the card MUST say that drafts are included. The same facts MUST
be part of its accessible name.

#### Scenario: Issues come from submitted and draft sections

- **WHEN** 11 issues of 7 products are counted and at least one section is a draft
- **THEN** the card says that there are 11 issues in 7 products, drafts included

### Requirement: A lead row shows the status of the lead's own section

A Period Summary row MUST show the worst product status of that lead's own
section, labeled as a product status. It MUST NOT attribute a co-author's status of
a shared product to the lead.

#### Scenario: A co-author blocks a shared product

- **GIVEN** two leads report on one product, one as on track and one as blocked
- **WHEN** the head reads the Period Summary
- **THEN** only the lead who reported the blocker has the Blocked status

### Requirement: Dashboard revoke confirmations wait for the server

The per-lead Revoke and Revoke all confirmations MUST follow the shared
confirmation outcome contract in `shared-confirm-delete-dialog`. They MUST NOT
say that a lead will be notified, because no letter is sent.

#### Scenario: Revoking one submission fails

- **WHEN** the head confirms Revoke for a lead and the request fails
- **THEN** the dialog stays open with the reason and a Retry action
- **AND** the lead's row still shows the submission

#### Scenario: Revoke all is in flight

- **WHEN** the head confirms Revoke all and the server has not answered
- **THEN** the dialog shows a pending label and cannot be dismissed
