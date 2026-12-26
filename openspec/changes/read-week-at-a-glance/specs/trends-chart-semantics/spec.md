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

#### Scenario: A long status at enlarged text size

- **WHEN** a status word no longer fits its cell below the small breakpoint
- **THEN** the word wraps inside the cell and remains fully visible
