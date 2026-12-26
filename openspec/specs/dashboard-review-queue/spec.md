# dashboard-review-queue Specification

## Purpose

One canonical Period Summary review queue per period lead: a compact expandable action queue that shows each lead’s own section status, signals and valid actions once, stays readable from phone to desktop, and puts the queue first on a phone.

## Requirements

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

### Requirement: Period Summary rows carry signal labels with an icon and a word

Each Period Summary row MUST show a separate status label with an icon and a
word next to its submission and review labels for: Blocked, At risk, No signal, a
pending reopen request, and a missed or late submission. Meaning MUST NOT rely on color
alone. The reopen label MUST reflect only pending requests for the report shown
on the dashboard, taken from every page of the pending request list; a pending
request for another week's report MUST NOT produce it. A deadline label MUST
appear only after the report deadline has passed and while the period is open: a
lead who has not submitted reads "Missed by N days", a lead whose submission
arrived after the deadline reads "Submitted N days late", and a row MUST NOT show
both. A started day counts as a whole day. No deadline label MUST appear for a
published or reopened period, or for a section that has been sent back to draft,
because the first submission time is no longer known there. It MUST NOT appear
either while the live activity of the reporter is missing or names a different
section status than the report. The deadline MUST
come from the report data already on the page, using the organization's deadline
moment.

#### Scenario: A blocked or at-risk lead

- **WHEN** a reporter's own section has a blocked or at-risk product status
- **THEN** the row shows "Blocked" or "At risk" with an icon and word next to its
  status labels
- **AND** a row with no product signal shows "No signal" with an icon and word

#### Scenario: A pending reopen request

- **WHEN** a reporter has a pending reopen request for the report shown on the
  dashboard, on any page of the pending request list
- **THEN** the reporter's row shows "Requests reopen" with an icon and word

#### Scenario: A pending request left from an earlier week

- **WHEN** a reporter's only pending reopen request belongs to an earlier week's
  report
- **THEN** the reporter's row has no "Requests reopen" label

#### Scenario: Before and after the deadline

- **WHEN** a reporter has not submitted and the report deadline is still in the
  future
- **THEN** the row has no deadline label
- **WHEN** the same reporter has not submitted and 25 hours have passed since the
  deadline
- **THEN** the row shows "Missed by 2 days" with an icon and word

#### Scenario: A report submitted after the deadline

- **WHEN** a reporter submitted 25 hours after the deadline of an open period
- **THEN** the row shows "Submitted 2 days late" and no "Missed by" label

#### Scenario: Submission times are no longer known

- **WHEN** the period is reopened, or the reporter's section has been sent back to
  draft
- **THEN** the row has no deadline label, whether or not it was submitted again

#### Scenario: Live activity is missing or out of date

- **WHEN** the live activity has not loaded, or its status for the reporter
  differs from the report section's status
- **THEN** the row has no deadline label

#### Scenario: A published period has passed its deadline

- **WHEN** the period is published and its deadline has passed
- **THEN** no row shows a deadline label

### Requirement: Period Summary rows name products marked without a risk

A collapsed Period Summary row MUST show the `statuses.markedCount` copy as plain text under the record count when the lead's section has products marked without a risk, not as a badge. The text MUST NOT be rendered when there are none.

#### Scenario: A lead has products marked without a risk

- **WHEN** a reporter's section has two products marked without a risk
- **THEN** the summary row shows plain text "Products marked without a risk: 2" under the record count in the active language
- **AND** the text is not rendered inside a badge pill

#### Scenario: A lead has no such products

- **WHEN** a reporter's section has no products marked without a risk
- **THEN** the summary row has no marked-products text

### Requirement: Period Summary rows stay compact at desktop width

At desktop width, Period Summary status labels MUST sit in one wrapping row inside a label column that is wider than the name and freshness columns. With three labels on a 1440-pixel viewport, a row MUST stay at most `6.5rem` tall. Moving the marked-products copy out of the badge group MUST NOT change the label meanings.

#### Scenario: A row has three status labels on a desktop

- **WHEN** a Period Summary row renders three labels at 1440 CSS pixels
- **THEN** the labels wrap within a wide label column
- **AND** the row height stays at most `6.5rem`
- **AND** the marked-products copy sits under the record count

### Requirement: The awaiting queue filter clears through a shared button and returns focus

The Period Summary "Show all" control MUST use the shared button component with
a 44px touch target. Activating it MUST clear the awaiting filter and move
keyboard focus to the Period Summary heading. When the queue is loaded, contains
more than zero reporters, and every reporter has submitted, the filtered empty
state MUST say every reporter submitted; an empty loaded queue MUST show the
previous empty-queue state instead. Without a weekly report, the panel MUST show
the loading or error state without queue controls. When the weekly report and
queue are available but a source is pending or has failed, an applied filter
MUST still be named with its "Show all"
control, MUST NOT show reporter counts, and an empty filtered list MUST say in
text that it may be incomplete.

#### Scenario: Head shows every reporter again

- **WHEN** the head activates "Show all" on the filtered queue
- **THEN** the queue filter is cleared
- **AND** keyboard focus is on the Period Summary heading
- **AND** the control uses a shared button with a 44px touch target

#### Scenario: Filtered queue has nobody awaiting

- **WHEN** the queue is loaded with reporters and every reporter has submitted
- **THEN** the filtered empty state says every reporter submitted

#### Scenario: The loaded queue has no reporters

- **WHEN** the loaded filtered queue has no reporters
- **THEN** the filtered empty state shows the previous empty-queue message

#### Scenario: Queue data is missing or failed

- **WHEN** the weekly report is loading or failed and no report is available
- **THEN** the panel shows loading or an error without the filter or "Show all"

#### Scenario: The queue is visible with incomplete data

- **WHEN** the weekly report and filtered queue are available but a source is pending or has failed
- **THEN** the filter is named without counts and "Show all" is available
- **AND** an empty filtered list says that it may be incomplete

### Requirement: The head dashboard puts the review queue first on a phone

Below the `md` breakpoint the Head dashboard MUST show the Review queue before
the KPI cards, changing only CSS `order` and keeping the markup order unchanged.
Below the `sm` breakpoint a queue row's primary action (Review, Open, Remind or
another primary control) MUST span the full available width, with the Details
disclosure on its own full-width line below it. From `md` up the layout stays
unchanged.

#### Scenario: The head opens the dashboard on a phone

- **WHEN** the dashboard renders below the `md` breakpoint
- **THEN** the Review queue appears before the KPI cards
- **AND** the markup order of the panels is unchanged

#### Scenario: A queue row renders below the small breakpoint

- **WHEN** a queue row renders below `sm`
- **THEN** its primary action takes the full width
- **AND** its Details disclosure sits on a separate full-width line below the primary action

#### Scenario: The dashboard renders from the medium breakpoint up

- **WHEN** the dashboard renders at `md` or wider
- **THEN** the KPI cards stay above the Review queue
- **AND** row actions keep their previous layout
