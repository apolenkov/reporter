# head-dashboard-clarity Specification

## Purpose

Keep the head dashboard focused on triage: placeholder-free KPI cards, submission and scope labeling, unbacked-mark accounting, and the deduplicated Blocked & At Risk block. The canonical per-lead Period Summary review queue — its rows, labels, actions and phone layout — lives in `dashboard-review-queue`.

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
section is a draft, the card MUST say that drafts are included; otherwise it MUST
say that only submitted sections are counted. The same facts MUST be part of its
accessible name. A Blocked & At Risk list with rows MUST name the same selection. Without issues
the card MUST say in one sentence where there are none: in the submitted sections,
or with drafts included.

#### Scenario: Issues come from submitted and draft sections

- **WHEN** 11 issues of 7 products are counted and at least one section is a draft
- **THEN** the card says that there are 11 issues in 7 products, drafts included
- **AND** the list says that drafts are included

#### Scenario: Every counted section is submitted

- **WHEN** 11 issues of 7 products are counted and no section is a draft
- **THEN** the card says that there are 11 issues in 7 products, submitted only
- **AND** the list says that only submitted sections are counted

#### Scenario: Submitted sections hold no issues

- **WHEN** no issue is counted and no section is a draft
- **THEN** the card says that there are no issues in the submitted sections

#### Scenario: No issues with drafts counted

- **WHEN** no issue is counted and at least one section is a draft
- **THEN** the card says that there are no issues, drafts included

### Requirement: Submission progress names the group and the organization

The head dashboard submission progress MUST label both scopes directly with
existing role-authorized data: the head's group and the whole organization. It
MUST NOT hide the scope explanation in a hover title. An admin without a
reporting group MUST see only the whole-organization count, including in the
ring and accessible name, with no group count or group pending badge. While the
group data has not arrived or failed to load, the card MUST NOT show a group
count or group pending badge. The Period Summary header MUST likewise state its
own group scope directly instead of explaining a gap in a title; an admin
without a group sees only the whole-organization count there.

#### Scenario: Group and organization differ

- **WHEN** the head's group has 5 submitted of 8 reporters and the organization
  has 5 submitted of 10
- **THEN** the submission card visibly states "My group 5 of 8 · whole
  organization 5 of 10" in the active language
- **AND** the card and the queue state the group scope without a title attribute

#### Scenario: The queue lists the whole group

- **WHEN** the Period Summary queue renders the reporters of the head's group
- **THEN** its count labels the group scope directly
- **AND** the queue does not claim the organization total as its own count

#### Scenario: An admin has no reporting group

- **WHEN** an admin without a reporting group opens the dashboard
- **THEN** the submission card shows only the whole-organization count
- **AND** the ring and accessible name use that whole-organization count
- **AND** no group count or group pending badge is rendered

#### Scenario: Group data has not settled

- **WHEN** the head's group data is still loading or failed to load
- **THEN** the submission card shows the whole-organization count
- **AND** no group count or group pending badge is rendered

### Requirement: Dashboard signals lead to filtered and expanded views through the page address

The dashboard MUST render the submission and risks cards as links. Activating
the submission card MUST filter the Period Summary queue to reporters who have
not submitted; activating it again MUST clear the filter. Activating the risks
card MUST expand the Blocked & At Risk block, scroll the block into view and
move focus to it; activating it again or using the block's own control MUST
collapse it. That focus MUST remain after the navigation state settles. The
collapse control MUST be rendered only while there are more issues than the
preview, and using it MUST keep focus on the control. When there are no blocked
or at-risk records the risks card MUST NOT be a link and MUST NOT expose
`aria-expanded`. The filter and expansion state MUST live in the page URL so
reloading and the browser Back control restore the same view.

#### Scenario: The head filters the queue to awaiting reporters

- **WHEN** the head activates the submission card
- **THEN** the page address records the awaiting filter
- **AND** the queue shows only reporters whose status is not submitted
- **AND** the queue shows the filtered count and a way to show every reporter

#### Scenario: Back restores the previous view

- **WHEN** the head activates the awaiting filter or expands the risks block and
  then uses the browser Back control
- **THEN** the queue filter or block expansion returns to its previous state

#### Scenario: The head expands the blocked and at-risk block from the risks card

- **WHEN** the head activates the risks card
- **THEN** the page address records the expanded state
- **AND** every issue of the blocked and at-risk block becomes visible
- **AND** the block is scrolled into view and receives focus

#### Scenario: The risks card has no records

- **WHEN** the dashboard has no blocked or at-risk records
- **THEN** the risks card is not rendered as a link
- **AND** it has no `aria-expanded` attribute

#### Scenario: The head collapses the expanded preview

- **WHEN** more than three issues exist and the head collapses the expanded block
- **THEN** the collapse control becomes the show-more control
- **AND** keyboard focus remains on that control

### Requirement: The Blocked & At Risk dashboard block previews the first three issues

The Blocked & At Risk block on the head dashboard MUST show the first three
issues with their product, stage, assignee, reason and severity label without
expanding. Blocked issues MUST be ordered before at-risk issues before the
preview is selected, preserving relative order within each severity. A product
card header severity and assignee line MUST summarize every issue of that
product, including issues hidden from the preview. At narrow widths the reason
MUST occupy its own full-width row below the stage and severity instead of
shrinking to a zero-width column. When more issues exist, the remaining issues
MUST sit behind one button that expands the complete per-product grouped list.
When expanded, the existing per-product cards MUST render all issues; a collapse
control MUST return to the preview. The header MUST remain a labelled summary
and count without a title-only explanation.

#### Scenario: Four issues exist

- **WHEN** the head opens the dashboard with four issues
- **THEN** the first three ordered issues show their reason without expansion
- **AND** the fourth issue is not shown until the head activates the show-more
  button
- **AND** expanding shows every issue in its per-product card

#### Scenario: A blocked issue follows three at-risk issues

- **WHEN** the first author has three at-risk issues and a second author has a
  blocked issue
- **THEN** the blocked issue is visible first in the preview

#### Scenario: A product has hidden issues

- **WHEN** a product's visible preview issues hide another issue of the same
  product
- **THEN** the product card header severity and assignee line still account for
  every issue of that product

#### Scenario: The block renders on a narrow screen

- **WHEN** an issue row renders at 360 CSS pixels with enlarged text
- **THEN** the reason sits in its own full-width row below the stage and severity

#### Scenario: No issues exist

- **WHEN** the dashboard has no blocked or at-risk issues
- **THEN** the block shows its heading and zero count
- **AND** no expand or collapse control is rendered

### Requirement: Dashboard KPI card links fill their cards

The submission and risks KPI card links MUST cover the whole card width and
height and draw a complete focus ring around the card. All three KPI cards MUST
place their content at the left with the same padding and vertically centred.
At 360 CSS pixels with enlarged text, only the count with its caption stays on
one line while the surrounding phrase may wrap, and a visual separator MUST NOT
end a wrapped line.

#### Scenario: The head focuses a KPI card link

- **WHEN** the head focuses the submission or risks card link
- **THEN** the link fills the card and its focus ring surrounds the card
- **AND** the card content is left-aligned and vertically centred
- **AND** the deadline card uses the same alignment and padding

#### Scenario: KPI copy wraps at enlarged text

- **WHEN** the submission scope, pending badge, queue count or report status
  badge renders at 360 CSS pixels with enlarged text
- **THEN** the label phrase may wrap
- **AND** only the number with its caption stays on one line
- **AND** the separator does not remain at the end of a wrapped line

### Requirement: Dashboard reopen moments use the organization time zone

The Head dashboard MUST format reopen request moments through the shared
organization-time formatter with the organization time zone hydrated into the
session, including the zone label and the year when the moment is not in the
current year on the organization's clock. The reopen request card MUST render
without waiting for the weekly report payload. It MUST NOT use the browser's
time zone. While the session is still unresolved, a moment is shown on UTC with
the UTC label.

#### Scenario: A reopen request is shown on the organization clock

- **WHEN** the dashboard lists a reopen request created at a moment whose day differs between UTC and the organization's time zone
- **THEN** the row shows the organization's day and time with the zone label
- **AND** a request from an earlier year shows its year
- **AND** the "requested" line renders from the session clock even when the weekly report payload is unavailable
