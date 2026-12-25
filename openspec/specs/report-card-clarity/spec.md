# report-card-clarity Specification

## Purpose

Make product report cards scannable and scope-correct through aligned rows, explicit ownership, structured risks, stage-scoped add actions, and non-duplicated attention signals. The report overview band and its activation into product accordions live in `report-overview-navigation`.

## Requirements

### Requirement: The stage chip is an identity label, not a status signal

An item's stage chip SHALL render with a single uniform treatment that names the
SDLC stage (and the contributing lead's initials), independent of the item's
workflow status. The item's workflow status (`in-progress` / `completed` /
`blocked` / `planned`) SHALL be conveyed by a separate signal on the row (left
stripe or a dedicated marker), never by the stage chip's fill.

#### Scenario: two items in different workflow states

- **WHEN** a product card renders a completed item and an in-progress item on the
  same stage
- **THEN** both stage chips render with the same uniform treatment
- **AND** the difference in workflow status is shown by the row stripe/marker,
  not by the chip color

#### Scenario: Repeated admitted decision-stage labels are updated

- **GIVEN** a decision read model contains two Planning stage labels and one Design label
- **WHEN** the decision metadata is rendered and then updated to one Design label and three Planning labels
- **THEN** its stage metadata displays exactly the supplied number of labels in the supplied order
- **AND** every label retains the same uniform identity treatment without changing stored report data

### Requirement: Needs Attention never duplicates an item

A product's escalation ("needs attention") SHALL fold into the Risks & Blockers
section as a leading row rather than render as a separate "Needs Attention"
banner, and SHALL be suppressed when its text matches the text of a row already
rendered in the same product card — whether a current/next-week item or a risk.
When it renders, it SHALL add information beyond what the item and risk rows
already show, and it SHALL carry a Flagged identity gutter and a Blocked /
At risk severity badge. The Risks & Blockers section renders when the product has
either structured risks or a distinct escalation.

#### Scenario: escalation text equals a shown item

- **WHEN** a product's escalation text is identical to a current-week item's text
- **THEN** no escalation row renders that duplicate text

#### Scenario: escalation text equals a shown risk

- **WHEN** a product's escalation text is identical to a rendered risk's text
- **THEN** no escalation row renders above the duplicate risk

#### Scenario: escalation adds information

- **WHEN** a product's escalation is a distinct head-facing summary
- **THEN** it renders as a leading row inside Risks & Blockers with a Flagged
  gutter and a Blocked / At risk badge
- **AND** no standalone "Needs Attention" banner appears

### Requirement: By-lead scope slices each product to one lead

In the head report "by lead" scope, a product card under a lead SHALL show only
that lead's own contribution to the product (their items, risks, decisions, and
stages). The "by product" scope SHALL continue to show the full cross-lead
aggregate of each product.

#### Scenario: a lead owns two products

- **WHEN** the head views the report grouped by lead and a lead owns two products
- **THEN** two product cards render under that lead, each limited to that lead's
  items and stages

#### Scenario: a product has multiple contributing leads

- **WHEN** a product was authored by two leads and the head groups by lead
- **THEN** each lead's card for that product shows only their own items
- **AND** no other lead's items appear in it

### Requirement: Add-item and add-risk offer stages scoped to the product

When a lead adds an item or risk, the SDLC stage options offered SHALL depend on
the selected product — only the stages relevant to that product (the author's
owned stages on it) are selectable.

#### Scenario: selecting a single-stage product

- **WHEN** a lead opens the add-item dialog and selects a product owned on one
  stage
- **THEN** only that stage is offered

#### Scenario: selecting a two-stage product

- **WHEN** a lead selects a product owned on Development and Testing
- **THEN** both Development and Testing are offered, and no unrelated stage is

### Requirement: A product card is scannable at a glance

The product card SHALL present its content so the head can read it at a glance:
no duplicated content, a clear hierarchy carried by typography and spacing rather
than competing fills, and the status signal legible without a legend.

#### Scenario: a presenter scans a card

- **WHEN** the head opens a product card with items, risks, and a decision
- **THEN** each section reads as a distinct block with no repeated content
- **AND** status indicators use the alarm hue (red) only for blocked content
- **AND** the structured `Impact` field label retains its explicit alarm-hue treatment for every risk, independently of severity

### Requirement: Product-card rows share a uniform aligned anatomy

Every content row in a product card SHALL render on one shared column grid so
that, within a card, all rows' stage labels share one left edge and all rows'
primary content (item text or risk problem) shares one left edge. This covers
current-week items, next-week items, risks, and decisions. A row's stage/owner
meta SHALL occupy a fixed-width gutter; a variable-width meta MUST NOT push the
content's left edge, so the content column does not jump from row to row.

The columns, left to right, SHALL be: a priority marker column, a status rail, a
fixed-width meta gutter (SDLC stage over the contributing lead's initials), the
content, and (for item rows) a status badge.

#### Scenario: items with different-width stages align

- **WHEN** a card renders current-week items whose stage labels differ in width
- **THEN** every item's text starts at the same horizontal position
- **AND** every item's stage label starts at the same horizontal position

#### Scenario: a prioritized item does not shift the gutter

- **WHEN** a card renders a prioritized item and an unprioritized item
- **THEN** the priority marker renders in its own column, not stacked above the
  stage
- **AND** both rows' stage labels sit at the same vertical offset from the row
  top (the gutter does not float)

### Requirement: Owner initials render on every content row

Every content row SHALL display the contributing lead's initials in its gutter.
This applies to current-week items, next-week items, risks, and decisions alike:
next-week items, risks, and decisions MUST NOT omit the owner that current-week
items show.

#### Scenario: a next-week item shows its owner

- **WHEN** a card renders a next-week item authored by a lead
- **THEN** the item's gutter shows that lead's initials and SDLC stage, not a
  bare "Planned" label

#### Scenario: a risk shows its owner

- **WHEN** a card renders a risk raised by a lead
- **THEN** the risk's gutter shows that lead's initials and stage

### Requirement: Risk rows render Impact and Mitigation as structured fields

A risk row SHALL render its problem, impact, and mitigation as distinct labeled
fields rather than a single run-on string. The `Impact` label SHALL use the
alarm (blocked) hue and the `Mitigation` value SHALL use the brand-green accent.

#### Scenario: a risk renders its three parts

- **WHEN** a card renders a risk with a problem, an impact, and a mitigation
- **THEN** the problem reads as a lead line
- **AND** `Impact` and `Mitigation` render as separate labeled rows beneath it

### Requirement: Portfolio buttons use valid native content

Portfolio Lead and Product navigation buttons SHALL contain phrasing content permitted by the HTML button content model while retaining their activation. A product without report content MUST NOT have a button; the Sections list names it under "No updates: N".

#### Scenario: Lead and active product cards

- **WHEN** the portfolio renders a Lead card or a Product card with report content
- **THEN** its native button contains valid phrasing descendants
- **AND** activation continues to request navigation to the corresponding Lead or Product

#### Scenario: Empty product card

- **WHEN** a product has no report content
- **THEN** the portfolio renders no button for it
- **AND** the Sections list names it under "No updates: N"

### Requirement: The unbacked mark is worded by the reading surface

The unbacked mark MUST reach clients as a typed signal without a sentence. The
report, its print view, the slides, the lead overview and the dashboard MUST take the
note from the dictionary of the reader's language and MUST NOT claim who set the
mark. The note MUST read as true next to any status: another stage or author of the
same product may have a recorded blocker. In the report the note MUST stand in the product header and in the Portfolio
Overview tile, next to the status. It MUST NOT open Risks & Blockers and MUST NOT
carry a Blocked or At risk badge. The Portfolio Overview MUST state the number of
products with a mark when it is not zero.

#### Scenario: A Russian reader opens a product marked red without a risk

- **WHEN** a live product is marked red and no risk is recorded for it
- **THEN** its header reads on track in Russian and carries a Russian note about the missing blocker
- **AND** Risks & Blockers has no row for the mark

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

### Requirement: Published and archived reports open content sections by default

The shared report body SHALL render every product section with content expanded on first display when the report is published or archived. Empty product sections SHALL keep no expandable panel, and a live or reopened, non-archived report SHALL keep its current collapsed default. Readers SHALL still be able to collapse and reopen a section manually.

#### Scenario: A reader opens a published report

- **WHEN** the report period is published and a product section has content
- **THEN** that section renders expanded on first display

#### Scenario: A reader opens an archived report

- **WHEN** the report is archived and a product section has content
- **THEN** that section renders expanded on first display

#### Scenario: A live report keeps the collapsed default

- **WHEN** the report is live and no product is targeted for navigation
- **THEN** product content sections stay collapsed until the reader opens one

#### Scenario: A published report keeps empty sections closed

- **WHEN** a product has no report content in a published report
- **THEN** it does not render an expandable panel
