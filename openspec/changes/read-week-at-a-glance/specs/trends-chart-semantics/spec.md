## ADDED Requirements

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

## MODIFIED Requirements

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

### Requirement: Period comparison identifies its two periods

The comparison table SHALL visibly identify the previous and latest period end dates from the same pair used for its query in a paragraph above the scroll wrapper. It SHALL retain a hidden caption, label status and risk columns by that direction and explain that risk change is latest minus previous. Its status cells SHALL use the product status badge, on one line from the `sm` breakpoint up and wrapping below it. Its wrapper SHALL use the same keyboard-focusable named region and visible focus indicator as the other tables, and its project column SHALL stay visible while scrolling.

#### Scenario: The compared pair changes

- **WHEN** the query uses a different previous and latest period pair
- **THEN** the table displays those exact dates beside the corresponding comparison values
- **AND** no unexplained A or B column remains
- **AND** status cells use the product status badge
- **AND** the explanatory date sentence remains outside horizontal scrolling
