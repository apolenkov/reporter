# trends-chart-semantics Specification

## Purpose

Trends presents status history, lead submissions and period comparison as accessible, keyboard-scrollable tables with product status badges and full period dates.

## Requirements

### Requirement: Trends history and lead submissions are readable tables

At widths above 768px, Status history SHALL render as a visible HTML table. Lead submissions SHALL render as a visible HTML table
(rows: projects or leads; columns: period end dates) with a `<caption>`,
`scope="col"`/`scope="row"` headers, no legend and no per-series colours.
Captions SHALL remain available to assistive technology without repeating the
visible section heading. Status cells SHALL reuse the product status badge
(label plus tone). Their words SHALL stay on one line from the `sm` breakpoint up; on a narrower screen
a word that does not fit SHALL wrap, never be cut. Status history SHALL list known deteriorations first, then known improvements,
then products with new risks, then products whose status appeared or disappeared.
Known equal statuses without new risks SHALL fold under a keyboard-accessible
count including blocked and at-risk counts. Products with neither a preceding
nor current status and no new risks SHALL fold separately last. A null or absent
endpoint SHALL NOT be a ranked severity change or known unchanged status.
The table wrapper SHALL scroll
horizontally, be keyboard-focusable and be named by its section heading, with
the same visible focus indicator across all three tables. The first name
column SHALL remain visible while scrolling, with an opaque background. The
document width SHALL NOT grow.

#### Scenario: A keyboard user reads a table

- **WHEN** the user tabs to a populated section
- **THEN** focus lands on the table region named by the section heading
- **AND** every cell exposes its status word or submission state as text
- **AND** decorative arrows and check marks are excluded from its accessible text
- **AND** Tab and Shift+Tab reveal each focused week or status link in the free scroll area beside the sticky name column

#### Scenario: Narrow viewport

- **WHEN** Trends renders at 375 CSS pixels
- **THEN** the page has no horizontal overflow
- **AND** Status history uses a compact product list with name and change, the
  current full status and week, and the two earlier actual statuses using the
  same screen labels as badges, a space and the localized week range for each;
  earlier links and the All weeks control retain accessible names and touch targets
- **AND** adjacent products have at least 8 CSS pixels of separation and All weeks
  stays on one line, including at 360 CSS pixels with 160% text, without shrinking
  or clipping the labels
- **AND** collapsed products omit separate gap rows; All weeks reveals full
  dated statuses and explicit report gaps
- **AND** Lead submissions retains its existing scroll wrapper and sticky names

#### Scenario: History prioritizes status changes

- **GIVEN** a worsened product, an improved product, a product with new risks,
  an unchanged product, an appeared status and a product without either status
- **THEN** worse and improved appear first in that order, then new risks and
  appeared/disappeared statuses; unchanged and no-status products fold separately

#### Scenario: A selected period range is loading

- **GIVEN** an already displayed range at the current viewport width
- **WHEN** the user selects a different range and its data is still loading
- **THEN** the selected control and section positions remain stable
- **AND** the loading skeleton reserves the measured section height without presenting previous data as current
- **AND** the section returns to its natural content height when the replacement settles or the viewport width changes

#### Scenario: The history first loads

- **WHEN** the first history response is still pending
- **THEN** its skeleton and ordinary rendered summary share responsive line-space reservation
- **AND** content exceeding the ordinary line budget may grow naturally without clipping

### Requirement: History highlights the latest reported period

Above Status history, a wrapping summary SHALL identify the latest
period end date and count projects by status using the existing product badges.
It SHALL omit zero groups and include nonzero No status counts. The latest
period column header and cells SHALL use an existing subtle muted surface.
Only that column SHALL show a muted Recovered or Slipped marker when a known
status improves or worsens against the preceding displayed period. Severity
SHALL use the shared canonical status order. Equal statuses, a single period,
or an unknown endpoint SHALL NOT produce a severity change marker. An appeared
or disappeared status SHALL be labeled in words. Marker words SHALL be
accessible text and their arrows SHALL be decorative.

#### Scenario: A reader checks the latest week

- **WHEN** the latest period has projects with reported or missing statuses
- **THEN** the summary uses only that period's status counts and includes every project
- **AND** the first nonzero status count includes a localized, declined product noun
- **AND** the latest column has a subtle surface highlight

#### Scenario: A known status changes

- **WHEN** a project's preceding and latest statuses are both known
- **THEN** a lower severity shows Recovered and a higher severity shows Slipped beside the latest badge
- **AND** an unchanged severity has no marker

#### Scenario: A status cannot be compared

- **WHEN** there is no preceding period or either status is missing
- **THEN** the latest cell retains its badge without a severity change marker
- **AND** an appeared or disappeared status is labeled explicitly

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

Within Status history, one summary SHALL compare the latest actual published
period with the preceding published period and name both dates. The duplicate
improved/worsened list SHALL NOT render. Each product with new risks SHALL show
its actual server-supplied count (never computed from the open risk delta); risks without a product SHALL stay visible in
the same summary. Weeks without a report SHALL retain their gap indication and
never create a change. Missing product status SHALL not be comparable.
Meaning SHALL NOT rely on colour alone.

#### Scenario: Statuses and risks changed

- **WHEN** a product went from On track to At risk and another gained two risks
- **THEN** the worsened product renders first and the other product shows its
  two new risks directly on its row or mobile item

#### Scenario: Missing status endpoint

- **WHEN** the latest or preceding product status is absent
- **THEN** one missing endpoint is labeled as appeared/disappeared; two missing
  endpoints without new risks fold separately and are not counted as unchanged

#### Scenario: One risk closed and another opened

- **WHEN** the open risk total remains unchanged but the response gives a new risk
- **THEN** the product shows one new risk

#### Scenario: Risks without a product

- **WHEN** only risks without a product are new
- **THEN** that actual server-provided count remains visible in the history summary

#### Scenario: Nothing changed

- **WHEN** the latest two known statuses match and no risk is new
- **THEN** only the accurately counted unchanged disclosure is shown for those products
- **AND** it names counts of blocked and at-risk products when nonzero

#### Scenario: One reported period

- **WHEN** fewer than two actual reports exist
- **THEN** the user sees the existing no-comparison explanation and known statuses
  ordered by current severity, blocked first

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
