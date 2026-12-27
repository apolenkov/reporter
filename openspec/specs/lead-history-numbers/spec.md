# lead-history-numbers Specification

## Purpose

Keep the numbers and dates of a history row true to its week and make changes readable without repeating counts.

## Requirements

### Requirement: History traffic-light totals match the report's effective status

Each personal history entry's traffic-light totals MUST count every owned
product by the same effective status the report shows for it. For a live section
that is the single rule of `status-risk-unification`; for a published week it is
the status frozen with the publication. Totals MUST NOT be counted from the raw
stored product status rows. Every entry MUST also carry the number of products
marked red or yellow without a covering risk, the card MUST state that number when
it is not zero, and the number MUST NOT change the totals.

#### Scenario: A blocked risk turns the card red

- **WHEN** a live section's product has a stored green status and a Blocked
  risk covering one of its owned stages
- **THEN** the history card counts that product as red, not green

#### Scenario: A red mark without a risk is counted apart

- **WHEN** a live section's stage is stored red and no complete risk covers it
- **THEN** the history card counts the product as on track
- **AND** the card says that one product is marked without a risk

### Requirement: The history streak follows calendar weeks

The streak MUST count completed periods back from the newest period of the
reader's authorized history. It MUST end at the first period that is not
completed and at the first calendar week that no period covers. Archived periods
MUST count, and the archive switch MUST NOT change the streak.
`reports.compiledHistory` MUST return it as `completedStreak`, counted over at most
the latest 100 authorized periods.

#### Scenario: A missing week ends the streak

- **GIVEN** completed weeks 51, 50 and 47
- **WHEN** the lead opens History
- **THEN** the streak is 2

#### Scenario: Archived weeks stay in the streak

- **GIVEN** five completed weeks in a row, of which the two oldest are archived
- **WHEN** the reader hides or shows archived reports
- **THEN** the streak is 5 both times

### Requirement: Each completed history row compares the previous completed week

Each completed row MUST compare the previous completed week within the loaded,
authorized history, even if that week is beyond the initially displayed rows.
Draft and reopened weeks MUST NOT take part. The comparison MUST use the actual
counts of blocked, at-risk, unmarked and on-track products, risks and items.
It MUST state the changes in words, with blocked and at-risk changes first,
without repeating the totals or presenting an uncertain overall direction.
Further changes MAY appear in that row's details. No earlier completed week in
the loaded list MUST be stated honestly.

#### Scenario: Two completed weeks

- **WHEN** a completed week has 3 blocked products and its predecessor has 1
- **THEN** the row says there are more blocked products
- **AND** the blocked count is shown only once

#### Scenario: A previous week outside the initial list

- **WHEN** the tenth visible completed week has its predecessor in the loaded but collapsed list
- **THEN** its comparison uses that predecessor without requiring another request

#### Scenario: One completed week

- **WHEN** the loaded list has a single completed week
- **THEN** its row says there is no earlier completed week in the list

### Requirement: A visible status uses words, not a colored edge

A history row MUST show a single outcome in words; color MAY distinguish that
outcome but MUST NOT be used as a separate colored edge. A week with a product
without a status MUST NOT be described as all on track.

#### Scenario: One blocked product

- **WHEN** a submitted week has on-track products and one blocked product
- **THEN** the row names the blocked count, without a separate colored edge

### Requirement: History dates do not contradict each other

A history entry MUST carry only times its source keeps. A published personal entry
MUST NOT present the publication time as its creation or last edit. Known times MUST
follow the order created, submitted, published while the period stays published.

#### Scenario: A published week

- **WHEN** a lead reads a week that was sent on Thursday and published on Friday
- **THEN** the row shows the submission time and the publication time is available in its details, with no invented creation or edit time

### Requirement: History discloses products without a status

Every personal and compiled history entry MUST carry the number of its products
without a status next to the on track, at risk and blocked counts, from the same
product set. A card MUST say that everything is on track only when at least one
product is on track and no product is at risk, blocked or without a status.
Otherwise its summary MUST name every nonzero deviation once, including products
without a status, with blocked first. The on-track count and other source-known
counts MAY appear in details without duplicating the deviations.

#### Scenario: A third of the products has no status

- **WHEN** a published week has 8 products on track and 4 without a status
- **THEN** the row states that 4 have no status
- **AND** it does not say that everything is on track

#### Scenario: Every product is on track

- **WHEN** every product of a week has the on-track status and at least one exists
- **THEN** the row says that everything is on track

#### Scenario: No products have a status

- **WHEN** every count is zero
- **THEN** the row says that no statuses exist, not that all are on track

### Requirement: A streak longer than the list explains itself

When the streak is longer than the number of listed periods, the lead's regularity line SHALL say in the same line that archived weeks count too. When the list covers the whole streak, the line SHALL NOT mention the archive.

#### Scenario: Archived weeks are hidden

- **GIVEN** a streak of 5 weeks and 3 listed periods
- **WHEN** the lead opens History
- **THEN** the streak line reads "Submitted 5 weeks in a row. Archived weeks count too."

#### Scenario: The list covers the streak

- **GIVEN** a streak of 2 weeks and 3 listed periods
- **WHEN** the lead opens History
- **THEN** the streak line reads "Submitted 2 weeks in a row."
