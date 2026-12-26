## ADDED Requirements

### Requirement: Head carousel cards show status and only a real coverage gap

The head slide strip cards MUST show the slide's status as a shape-distinct
glyph together with its status word instead of a "Readiness: N%" percentage.
The status MUST be the slide's worst status and use the same status word as the
active slide article header. A card MUST show a "Filled X of Y" count only when
at least one required slide field is missing; a slide with no gap MUST NOT show
a coverage count. The owner name MUST wrap up to two lines instead of truncating
on one. The carousel arrows MUST be at least 44px touch targets. The carousel
MUST show an "N / M" slide counter above or below the card strip so a 180px
card is fully visible at 320px width.

#### Scenario: blocked slide card

- **WHEN** a slide is blocked and all required fields are filled
- **THEN** its carousel card shows the blocked glyph and the same status word
  as the active slide header
- **AND** it shows no "Readiness: 100%" and no filled count

#### Scenario: slide with a coverage gap

- **WHEN** a slide misses one of five required fields
- **THEN** its carousel card shows "Filled 4 of 5"

#### Scenario: carousel status matches the active header

- **WHEN** a green product has no priority, a red activity, or no current or
  next records
- **THEN** the carousel card status word equals the status word in the active
  slide article header

#### Scenario: long owner name and counter

- **WHEN** a slide owner name is long and the deck shows slide 2 of 12
- **THEN** the owner name wraps to at most two lines
- **AND** the carousel shows "2 / 12" above or below the card strip
- **AND** each arrow is a 44px touch target and a card is fully visible at
  320px width
