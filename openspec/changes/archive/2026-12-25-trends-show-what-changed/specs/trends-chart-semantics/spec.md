## ADDED Requirements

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

## MODIFIED Requirements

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
