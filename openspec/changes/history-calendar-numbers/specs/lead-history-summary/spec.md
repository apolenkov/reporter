## ADDED Requirements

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

## MODIFIED Requirements

### Requirement: History list is ordered by reporting-period chronology

The lead history list MUST order entries by reporting-period chronology,
newest period first (`report.periodStart` descending), NOT by the report
section row's creation time. The order MUST match the compiled-history
order used for the head/viewer view so both reads of the same surface
agree. A stable secondary tiebreak MUST be applied so entries that share
a period boundary keep a deterministic order.

#### Scenario: Lead opens history and the latest period is on top

- **WHEN** a lead opens `/reports` and the list renders multiple periods
- **THEN** the entry for the most recent reporting period appears first
- **AND** entries descend by reporting-period date, regardless of when
  each section row was created

#### Scenario: Summary streak reads the same order as the list

- **WHEN** the summary rail states the "submitted N weeks in a row" streak
- **THEN** it counts down the same newest-period-first order the list uses, over
  the whole history rather than the entries the archive switch leaves

### Requirement: Non-lead summaries describe periods, not personal submissions

For roles other than lead, the history summary rail MUST be titled as a
portfolio summary, MUST NOT show a completed-over-total ratio, and MUST phrase its
streak as "Completed N weeks in a row". Lead copy MUST keep "My History Summary"
and "Submitted N weeks in a row" and state how many of the listed weeks were submitted.

#### Scenario: Viewer opens History

- **WHEN** a viewer opens `/reports`
- **THEN** the rail is titled "Portfolio History Summary"
- **AND** it shows no submission count and no completion ratio

#### Scenario: A single completed or incomplete recent entry is described

- **WHEN** the streak is one or the most recent reporting period is incomplete, including reopened
- **THEN** copy names the most recent period without inventing last-week recency or draft status, and uses completed for viewer mode and submitted for Lead completion

## REMOVED Requirements

### Requirement: History summary aggregates count only completed periods

**Reason**: The rail no longer aggregates across weeks.
**Migration**: "The history rail compares two completed weeks" keeps drafts and reopened weeks out.

### Requirement: Aggregate footer denominator matches what it counts

**Reason**: The footer with sums across weeks is removed.
**Migration**: None.
