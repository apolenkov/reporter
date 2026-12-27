## MODIFIED Requirements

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

#### Scenario: History rows use latest status severity and name

- **GIVEN** projects have Red, Yellow, Green, or missing statuses in the latest displayed period
- **WHEN** Status history renders with only one published period in the selected range
- **THEN** rows follow Red, Yellow, Green, then No status order, with project names breaking equal-status ties
- **AND** an earlier Red or Yellow outside the range does not promote a row whose latest status is Green or No status
- **AND** a null or absent latest status stays in the No status group even when an earlier status was reported

#### Scenario: Large text on a phone

- **WHEN** Trends renders at 360 CSS pixels with text enlarged to 160 percent
- **THEN** Lead submissions fits one whole period column beside the names and Status history shows each product with its current week
- **AND** a status such as "No status" is readable in full, on two lines when needed

#### Scenario: A long status at enlarged text size

- **WHEN** a status word no longer fits its cell below the small breakpoint
- **THEN** the word wraps inside the cell and remains fully visible
