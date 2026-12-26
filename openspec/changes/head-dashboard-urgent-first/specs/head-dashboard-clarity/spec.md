## ADDED Requirements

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

## REMOVED Requirements

### Requirement: The Blocked & At Risk dashboard block is collapsed by default

**Reason**: The block now previews the first three issues with their reasons
without expansion; hiding every issue behind a collapsed block hid the urgent
signals.

**Migration**: "The Blocked & At Risk dashboard block previews the first three
issues".

### Requirement: The queue action link shows a focus frame that stands apart from its fill

The Review and Open links of the review queue MUST use the shared keyboard focus
outline: the ring colour with a gap between the outline and the control. They
MUST NOT replace it with a ring of the fill colour, and the row MUST NOT clip
the outline.

#### Scenario: A keyboard user reaches the filled Review link

- **WHEN** the Review link receives keyboard focus
- **THEN** its outline is visible apart from the green fill
