## ADDED Requirements

### Requirement: Closed product rows keep a compact two-line layout

A closed product row at 768 px and wider MUST render the product name and status
on the first line with the lead name at the right edge, and the essence with the
unbacked-mark note on a second line, separated by a gap; the essence is cut after two lines and the
note is never cut. The lead MUST NOT take more than 45 percent of the line. Below 768 px the row MUST render the name and status,
then the essence, then the lead with the note on one wrapping line. A row whose
essence fits one line MUST NOT be taller than 80 px. A long unbroken product
name MUST wrap and MUST NOT push the lead name out of the row. The button MUST
keep its accessible name, disclosure state, print marker and a visible focus
ring, and MUST stay at least 44 px tall on a phone.

#### Scenario: A closed product row joins its notes on the second line

- **WHEN** a closed product has an essence and an unbacked mark at 768 px or wider
- **THEN** the first line holds the name, status and right-aligned lead
- **AND** the second line holds the essence and the note
- **AND** the row is no taller than 80 px when the essence takes one line

#### Scenario: A phone keeps the lead and note together

- **WHEN** a closed product renders below 768 px
- **THEN** the name and status come first, then the essence
- **AND** the lead and optional note share one wrapping line
- **AND** the row keeps the 44 px touch target

#### Scenario: A long unbroken name wraps

- **WHEN** a product name has 60 or more Latin characters without spaces
- **THEN** the name wraps inside its line
- **AND** the lead stays inside the row at the right edge
- **AND** the status stays visible

### Requirement: Direction cards keep a compact two-line layout

A direction card at 768 px and wider MUST show the status icon, activity name,
status word, lead and linked products on the first line, with the lead and
products at the right; the note and the summary disclosure button MUST share
the second line with the button at the right; opened records MUST take the full
card width below them. A direction without a note and
without records MUST occupy one line no taller than 56 px; a direction with
records and no note keeps the button on its second line. Below 768 px the card
MUST render the name and status, then the lead and products on one line, then
the note, then the button. The disclosure button and its counter content MUST
stay at least 44 px tall on a phone, MUST keep its focus ring, and the card MUST
keep its existing records, sorting, quiet folding and print behavior.

#### Scenario: A direction shares its second line with the summary button

- **WHEN** a direction with a note and records renders at 768 px or wider
- **THEN** the first line holds the icon, name, status word, lead and products
- **AND** the second line holds the note and the right-aligned summary button
- **AND** the button keeps its accessible name and expands the records

#### Scenario: A direction without a note or records stays one line

- **WHEN** a direction has no note and no records at 768 px or wider
- **THEN** the card renders one line
- **AND** its height is no more than 56 px
- **AND** no disclosure button or empty second row is rendered

#### Scenario: A phone stacks the direction card

- **WHEN** a direction card renders below 768 px
- **THEN** the name and status come first, then lead and products on one line
- **AND** the note and the button follow
- **AND** the button keeps the 44 px touch target and visible focus

#### Scenario: A long direction name wraps

- **WHEN** an activity name has 60 or more Latin characters without spaces
- **THEN** the name wraps inside the card
- **AND** the lead and products stay inside the card

### Requirement: Product section lists use tight row gaps

The gap between consecutive product rows MUST be 8 px in the compiled report
sections, matching the other dense lists.

#### Scenario: Product rows are spaced by 8 px

- **WHEN** the report renders several product rows
- **THEN** the product list uses the 8 px vertical gap

### Requirement: Compiled report rows are shared across reading surfaces

Published reports and the viewer MUST render the same product and direction row
components as the head report, with no separate layout copy. Print markers MUST
stay unchanged. In print a product row MUST keep the order name, note, lead, one
per line, and a direction card MUST keep all its text in the compact form.

#### Scenario: Published and viewer reports share row markup

- **WHEN** the same report is read by the head, the viewer and a published link
- **THEN** all surfaces render the same product and direction components
- **AND** the product print content marker and print expansion marker remain

#### Scenario: Printing keeps its contract

- **WHEN** the report is printed while rows are collapsed
- **THEN** the product header keeps its print content marker
- **AND** the product panel keeps its print expansion marker
- **AND** directions with records remain printable
