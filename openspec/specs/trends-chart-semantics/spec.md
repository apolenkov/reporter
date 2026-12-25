# trends-chart-semantics Specification

## Purpose

Trends presents status history, lead submissions and period comparison as accessible, keyboard-scrollable tables with product status badges and full period dates.

## Requirements

### Requirement: Trends history and lead submissions are readable tables

Status history and Lead submissions SHALL render as visible HTML tables
(rows: projects or leads; columns: period end dates) with a `<caption>`,
`scope="col"`/`scope="row"` headers, no legend and no per-series colours.
Captions SHALL remain available to assistive technology without repeating the
visible section heading. Status cells SHALL reuse the product status badge
(label plus tone). Their words SHALL stay on one line from the `sm` breakpoint up; on a narrower screen
a word that does not fit SHALL wrap, never be cut. Status history rows
SHALL be ordered by the latest displayed period's status using shared canonical
severity (Red, Yellow, Green, then No status), then by project name. A null or
absent latest-period status SHALL remain No status for ordering; earlier
statuses SHALL NOT override it. The table wrapper SHALL scroll
horizontally, be keyboard-focusable and be named by its section heading, with
the same visible focus indicator across all three tables. The first name
column SHALL remain visible while scrolling, with an opaque background. The
document width SHALL NOT grow.

#### Scenario: A keyboard user reads a table

- **WHEN** the user tabs to a populated section
- **THEN** focus lands on the table region named by the section heading
- **AND** every cell exposes its status word or submission state as text
- **AND** decorative arrows and check marks are excluded from its accessible text

#### Scenario: Narrow viewport

- **WHEN** Trends renders at 375 CSS pixels
- **THEN** the page has no horizontal overflow and the table scrolls inside its wrapper
- **AND** project or lead names remain visible while the periods scroll

#### Scenario: History rows use latest status severity and name

- **GIVEN** projects have Red, Yellow, Green, or missing statuses in the latest displayed period
- **WHEN** Status history renders
- **THEN** rows follow Red, Yellow, Green, then No status order, with project names breaking equal-status ties
- **AND** an earlier Red or Yellow does not promote a row whose latest status is Green or No status
- **AND** a null or absent latest status stays in the No status group even when an earlier status was reported

#### Scenario: Large text on a phone

- **WHEN** Trends renders at 360 CSS pixels with text enlarged to 160 percent
- **THEN** one whole period column fits beside the names
- **AND** a status such as "No status" is readable in full, on two lines when needed

### Requirement: History highlights the latest reported period

Above Traffic-light history, a wrapping summary SHALL identify the latest
period end date and count projects by status using the existing product badges.
It SHALL omit zero groups and include nonzero No status counts. The latest
period column header and cells SHALL use an existing subtle muted surface.
Only that column SHALL show a muted Recovered or Slipped marker when a known
status improves or worsens against the preceding displayed period. Severity
SHALL use the shared canonical status order. Equal statuses, a single period,
or an unknown endpoint SHALL NOT produce a change marker. Marker words SHALL
be accessible text and their arrows SHALL be decorative.

#### Scenario: A reader checks the latest week

- **WHEN** the latest period has projects with reported or missing statuses
- **THEN** the summary uses only that period's status counts and includes every project
- **AND** the latest column has a subtle surface highlight

#### Scenario: A known status changes

- **WHEN** a project's preceding and latest statuses are both known
- **THEN** a lower severity shows Recovered and a higher severity shows Slipped beside the latest badge
- **AND** an unchanged severity has no marker

#### Scenario: A status cannot be compared

- **WHEN** there is no preceding period or either status is missing
- **THEN** the latest cell retains its badge without a change marker

### Requirement: Lead submissions present submission state honestly

The Lead submissions table SHALL display Submitted quietly when the existing
API submittedSections value is positive and a noticeable Not submitted mark
with an icon and attention styling when it is zero or absent for that lead. The
Not submitted word and styling SHALL differ from the No reports gap mark and
from No status. It SHALL retain separate rows for distinct lead IDs even when
display names match. This presentation SHALL NOT describe the value as velocity
or throughput and SHALL NOT change submission counts or membership; the period
metadata carries its report id as for other analytics periods.

#### Scenario: A lead has or has not submitted

- **WHEN** a period returns a positive submittedSections count for one lead and no submission for another
- **THEN** their cells show Submitted and Not submitted respectively
- **AND** the Not submitted cell has an icon and is not muted
- **AND** the heading and hidden caption identify Lead submissions

#### Scenario: A gap and a missing submission are different

- **WHEN** a gap column and an unsubmitted lead cell appear in the same table
- **THEN** the gap carries the word No reports and the cell carries Not submitted

### Requirement: Period comparison identifies its two periods

The comparison table SHALL visibly identify the previous and latest period end dates from the same pair used for its query in a paragraph above the scroll wrapper. It SHALL retain a hidden caption, label status and risk columns by that direction and explain that risk change is latest minus previous. Its status cells SHALL use the product status badge, on one line from the `sm` breakpoint up and wrapping below it. Its wrapper SHALL use the same keyboard-focusable named region and visible focus indicator as the other tables, and its project column SHALL stay visible while scrolling.

#### Scenario: The compared pair changes

- **WHEN** the query uses a different previous and latest period pair
- **THEN** the table displays those exact dates beside the corresponding comparison values
- **AND** no unexplained A or B column remains
- **AND** status cells use the product status badge
- **AND** the explanatory date sentence remains outside horizontal scrolling

### Requirement: Lead submissions show each period total and missed rows first

The Lead submissions table SHALL show, for every displayed period column, a total phrase "Submitted N of M" (Russian: "Отправили N из M"), where N is the number of distinct lead rows whose `submittedSections` value is positive for that period and M is the number of lead rows in the table. The rows SHALL list reporters with at least one Not submitted cell before reporters with no omitted submission in any displayed period, keeping their existing relative order inside each group. Gap columns SHALL NOT count as omissions. This summary and ordering SHALL NOT change submission counts, membership, or the analytics API.

#### Scenario: A period shows how many leads submitted

- **WHEN** one period has one submitted lead and one lead with zero submitted sections
- **THEN** that period's total reads "Submitted 1 of 2"

#### Scenario: A missed row moves above a complete row

- **WHEN** a lead with a missed submission appears after a lead with no missed submissions
- **THEN** the lead with the missed submission renders first
- **AND** the relative order of leads with no omission stays unchanged

#### Scenario: A gap does not count as a missed submission

- **WHEN** a period has no report between two published periods
- **THEN** the gap column renders as a gap without a total and does not mark a lead row as having an omission

### Requirement: Weeks without a report since the last publication are marked

Status history and Lead submissions SHALL show a "No reports" gap column as the
newest column when a whole week between the latest published period and the
current week has no report. The current week SHALL NOT count: it is not due yet.

#### Scenario: Old data does not pass for fresh

- **WHEN** the latest report was published four weeks ago
- **THEN** a gap column stands before it in both tables

#### Scenario: The last week is published

- **WHEN** the latest published period is the week before the current one
- **THEN** no gap column precedes it

### Requirement: The latest history column is named as the latest

The header of the latest displayed period column in Status history SHALL include the visible word "Latest" (Russian: "Последняя") in addition to the linked period date. The newest-first column order SHALL NOT change, and the label SHALL be part of the header text.

#### Scenario: A reader checks which week is the latest

- **WHEN** Status history renders multiple published periods
- **THEN** the latest period's header names the date and includes the visible word "Latest"
- **AND** older period headers do not include the word
- **AND** the order of period columns stays newest first

### Requirement: Trends shows what changed since the previous report

Above the Trends tables, a block titled "What changed since the previous report"
SHALL compare the latest published period with the preceding published period
and SHALL name the dates of both, because weeks can lie between them. It SHALL
list products whose known status improved, products whose known status worsened
and products whose status appeared or went missing, each with the product name
and both status words. It SHALL list products with new risks, with the product
name and the number of new risks, and the new risks that belong to no product
as their own line. Both numbers SHALL be taken from the analytics response as
they are; the web SHALL NOT derive them from open risk counts. When nothing of
this happened, or when fewer than two periods exist, it SHALL show one calm
sentence instead of empty lists. Meaning SHALL NOT rely on colour alone.

#### Scenario: Statuses and risks changed

- **WHEN** a product went from On track to At risk and another gained two risks
- **THEN** the block names both products
- **AND** the worsened product shows its previous and new status words
- **AND** the two risks are listed as new risks

#### Scenario: A status went missing

- **WHEN** a Blocked product has no status in the latest period
- **THEN** the block names the product with Blocked and No status
- **AND** the calm sentence is absent

#### Scenario: One risk closed and another opened

- **WHEN** a product has as many open risks as before and one of them is new
- **THEN** the block lists one new risk for the product

#### Scenario: An activity gained risks

- **WHEN** the only new risks are on an activity without a product
- **THEN** the new risks are listed as belonging to no product

#### Scenario: Nothing changed

- **WHEN** the latest two periods have the same known statuses and no risk is
  new
- **THEN** the block shows one calm sentence and no empty lists

### Requirement: Trends links week dates and statuses to the report

When a displayed period carries a `reportId` from the analytics response, the
week date header in Traffic-light history and Lead submissions SHALL be a link
to `/reports/<reportId>`, and each status cell in Traffic-light history SHALL
link to the same report. The status link SHALL expose an accessible name with
the product name, the period range, the status word and an open verb. A period
without a report id SHALL render plain text. Linking SHALL NOT widen report
access or invent a report id; the API SHALL return only the id of the admitted
winning snapshot.

#### Scenario: A reader opens the week report

- **WHEN** the reader follows the date or status link of a published period
- **THEN** the target is `/reports/<reportId>` for that period's admitted report
- **AND** the status link announces product, period, status and that it opens

#### Scenario: No report id is available

- **WHEN** a period has no report id
- **THEN** its date and status render without a link

### Requirement: Weekly open risks appear as a row

Traffic-light history SHALL include a row labelled "Open risks" with the number
of open risks for each displayed period column. The numbers SHALL come from the
existing `analytics.trafficLightHistory` response as `openRisks` parallel to
`periods`; each project row SHALL also carry `riskCounts` parallel to
`statuses`. Counts SHALL use only complete risks of the winning snapshot with
the same group admission, lead filter and product filter as statuses, SHALL NOT
be drawn as a chart or with a legend or second axis, and SHALL align to the
left edge of their columns like the status labels above them.

#### Scenario: Weekly risk counts render

- **WHEN** history returns two periods with open risk counts 2 and 1
- **THEN** the "Open risks" row shows 2 and 1 under the matching period columns

#### Scenario: Another group's risks stay hidden

- **WHEN** a session from one group reads history of a report that also holds
  another group's risks
- **THEN** the other group's risks are absent from the weekly open risk counts
  and from the project risk counts

### Requirement: Gaps between published periods are marked as no reports

Consecutive displayed periods with at least seven missing days between them SHALL
be separated by a narrow hatched column whose header carries the visible word
"No reports" for sight. The rows SHALL show only the hatching and keep the word
"No reports" for screen readers, without repeating it visibly in every cell. This mark
SHALL be visibly and textually different from "No status" and from "Not
submitted". The newest period SHALL stay on the left.

#### Scenario: Working weeks are adjacent

- **WHEN** periods run from Monday to Friday week after week
- **THEN** no "No reports" column appears between them

#### Scenario: Three weeks are missing between two periods

- **WHEN** the history contains periods ending Aug 30 and Sep 21
- **THEN** a hatched "No reports" column appears between their columns
- **AND** its header carries the visible words "No reports"
- **AND** its cells carry the words only for screen readers instead of repeating them visibly

### Requirement: Trends tables fit narrow screens

At 390 CSS pixels the history table SHALL show the name column and at least two
complete week columns without scrolling the page, also with a gap column
between them. At 360 CSS pixels with text
size at 160% the document SHALL NOT scroll horizontally; only the table wrapper
SHALL scroll. Touch targets SHALL stay at least 44px and status words SHALL stay
visible. On a phone the sticky name column SHALL be no wider than 40% of the
visible table width, SHALL hyphenate Russian words by syllables, and each data
column SHALL be wide enough for the "No status" label to fit whole inside its
cell.

#### Scenario: A phone shows two weeks

- **WHEN** Trends renders at 390 CSS pixels
- **THEN** the name column and at least two week columns are visible

#### Scenario: Large text on a narrow phone

- **WHEN** Trends renders at 360 CSS pixels with 160% text
- **THEN** the page has no horizontal overflow and the table wrapper scrolls
- **AND** the name column takes at most 40% of the visible table width and hyphenates long words
- **AND** the data column holds the "No status" label whole
