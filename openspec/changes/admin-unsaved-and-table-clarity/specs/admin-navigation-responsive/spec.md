## ADDED Requirements

### Requirement: Admin phone headers keep search and filters together

On a phone, an admin tab header MUST place its search field and the
`Filters (N)` toggle in one row, with the filter panel appearing below that
row when opened. The search field MUST be able to shrink within the row while
the toggle stays readable. A user card on a phone MUST NOT render a position
row or placeholder when the stored position is empty; from the `sm` breakpoint
up, the users table MUST keep a dash placeholder in the empty position cell.

#### Scenario: Search and Filters share one phone row

- **WHEN** an admin tab header with search and filters renders at phone width
- **THEN** the search field and the `Filters (N)` toggle sit in the same row
- **AND** the toggle does not stretch to a full row of its own
- **AND** the opened filter panel appears below them

#### Scenario: User without a position on a phone

- **WHEN** an admin views a phone user card for a user whose position is empty
- **THEN** the card has no position row and no dash placeholder
- **AND** the other labelled card fields remain

#### Scenario: User without a position on desktop

- **WHEN** an admin views the users table from the `sm` breakpoint up for a
  user whose position is empty
- **THEN** the empty position cell is visible and shows a dash placeholder

### Requirement: Users table header stays visible while scrolling

The desktop Users table MUST keep its horizontal scroll inside a scroll area
whose height is capped at 70dvh from the `sm` breakpoint up, and that area MUST
use automatic overflow instead of `overflow-visible`. The header MUST stick
inside that scroll area while the admin scrolls through the list, without
adding a sorting control. The phone record cards MUST keep their
screen-reader-only header treatment without showing a sticky visible header.

#### Scenario: Long users list scrolls

- **WHEN** the admin scrolls a long Users table on a desktop-width screen
- **THEN** the column header row stays at the top of the bounded scroll area
- **AND** the column labels are unchanged and have no sorting controls

#### Scenario: Wide users table keeps bounded scrolling

- **WHEN** the Users table renders from the `sm` breakpoint up
- **THEN** its scroll region caps height at 70dvh and scrolls automatically
- **AND** it does not use `overflow-visible`

#### Scenario: Phone user cards

- **WHEN** the Users table renders at phone width
- **THEN** the column header is visually hidden for screen readers only
- **AND** record cards keep their labelled fields
