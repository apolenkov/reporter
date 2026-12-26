# lead-history-numbers Specification

## Purpose

Keep the numbers, colors and dates of a history entry and of the summary rail true to the week they describe, so the reader can compare weeks without opening them.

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
- **WHEN** the reader opens History
- **THEN** the streak is 2

#### Scenario: Archived weeks stay in the streak

- **GIVEN** five completed weeks in a row, of which the two oldest are archived
- **WHEN** the reader hides or shows archived reports
- **THEN** the streak is 5 both times

### Requirement: The history rail compares two completed weeks

The rail MUST name the latest completed week of the list and the completed week
before it. For both it MUST show the products blocked, at risk and on track, the
risks and the items. Products without a status MUST be shown when either week has
any. The rail MUST NOT add product statuses up across weeks. A draft and a reopened
week MUST NOT take part.

#### Scenario: Two completed weeks

- **WHEN** the latest completed week has 3 blocked products and the one before has 1
- **THEN** the rail names both weeks and shows 3 blocked, previously 1

#### Scenario: One completed week

- **WHEN** the list has a single completed week
- **THEN** the rail shows its numbers and says that there is no earlier week to compare

### Requirement: The edge of a history card shows the worst status of its week

The edge MUST take the color of the worst product status of the week. A week in
which any product has no status MUST NOT look on track, and a draft MUST have a
neutral edge. The same status MUST be readable as text on the card.

#### Scenario: One blocked product

- **WHEN** a submitted week has products on track and one blocked product
- **THEN** the edge has the blocked color and the card names the blocked count

### Requirement: History dates do not contradict each other

A history entry MUST carry only times its source keeps. A published personal entry
MUST NOT present the publication time as its creation or last edit. Known times MUST
follow the order created, submitted, published while the period stays published.

#### Scenario: A published week

- **WHEN** a lead reads a week that was sent on Thursday and published on Friday
- **THEN** the card shows both times and no creation or edit time

### Requirement: History discloses products without a status

Every personal and compiled history entry MUST carry the number of its products
without a status next to the on track, at risk and blocked counts, from the same
product set. A card MUST say that everything is on track only when at least one
product is on track and no product is at risk, blocked or without a status.
Otherwise its summary MUST name the number of products and the count of each
non-empty status, including products without a status. The summary rail MUST
disclose products without a status when there are any, and every row of its week
comparison MUST name what it counts: products, risk records or work records.

#### Scenario: A third of the products has no status

- **WHEN** a published week has 8 products on track and 4 without a status
- **THEN** the card says that 8 of its 12 products are on track and 4 have no status
- **AND** it does not say that everything is on track

#### Scenario: Every product is on track

- **WHEN** every product of a week has the on track status
- **THEN** the card says that everything is on track

### Requirement: A history status chip names its unit

A status chip on a history card MUST name the number of products together with
their status, in the reader's language and with the matching plural form.

#### Scenario: Three products are on track

- **WHEN** a week has three products on track
- **THEN** its chip reads "3 products on track" (Russian: "3 продукта в графике")

### Requirement: A streak longer than the list explains itself

When the streak is longer than the number of listed periods, the summary rail SHALL say in the same line that archived weeks count too. When the list covers the whole streak, the line SHALL NOT mention the archive.

#### Scenario: Archived weeks are hidden

- **GIVEN** a streak of 5 weeks and 3 listed periods
- **WHEN** the reader opens History
- **THEN** the streak line reads "Submitted 5 weeks in a row. Archived weeks count too."

#### Scenario: The list covers the streak

- **GIVEN** a streak of 2 weeks and 3 listed periods
- **WHEN** the reader opens History
- **THEN** the streak line reads "Submitted 2 weeks in a row."
