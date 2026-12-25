## ADDED Requirements

### Requirement: Analytics periods identify their report and history counts weekly open risks

Every `AnalyticsPeriod` returned by `trafficLightHistory`, `leadVelocity` and
`periodComparison` MUST carry `reportId` of the winning admitted snapshot.
`trafficLightHistory` MUST also return `openRisks`, an array parallel to
`periods` with the number of open risks per period, and each history row MUST
carry `riskCounts` parallel to `statuses` with that project's open risks per
period. Counts MUST come only from complete risks of the winning snapshot,
using the same group admission, lead filter and product filter as the statuses;
a foreign group's risks MUST NOT be counted. Response validation MUST reject
arrays whose lengths differ from the period count, and cached responses without
these fields MUST be recomputed.

#### Scenario: History returns report ids and weekly risk counts

- **WHEN** an authorized session reads two published periods with two and one
  complete risks
- **THEN** each period carries the report id of its winning snapshot
- **AND** `openRisks` is `[2, 1]`
- **AND** each row's `riskCounts` has two entries matching its project's risks

#### Scenario: Another group's risks do not leak

- **GIVEN** one published report holds a group-A section without risks and a
  group-B section with a risk
- **WHEN** a group-A head reads `trafficLightHistory`
- **THEN** the weekly open risk count and the project risk counts are zero
- **AND** an admin sees the group-B risk counted once

#### Scenario: Risk arrays have the wrong length

- **WHEN** a history response has `openRisks` or a row's `riskCounts` shorter
  than its `periods`
- **THEN** the schema rejects it

### Requirement: History counts new risks by the records themselves

`trafficLightHistory` MUST return `newRiskCounts` on each project row and
`newRisksWithoutProduct` for the other risks, both parallel to `periods`. A
period without an earlier period in the response MUST be `null`: there is
nothing to compare with. Both MUST use the same winning snapshots, group
admission, lead filter and product filter as the open risk counts, and the
response MUST NOT carry risk texts. Cached responses without these fields MUST
be recomputed.

A risk of a period is new when the previous period holds no risk of the same
product with the same `stableId` or the same text. Texts MUST be compared after
Unicode NFKC normalization, trimming, collapsing whitespace runs to one space
and lower-casing. Matching MUST be one to one, identities before texts, so one
earlier risk explains at most one later risk. Risks without a product form
their own group. Risk records carry no closed state, so every risk of the
previous period takes part.

Known limits: a risk that was reworded and got a new `stableId` counts as new;
a risk absent from the previous period counts as new even if an older period
held it.

#### Scenario: One risk closed and another opened

- **WHEN** one of two risks is gone and a different one appears
- **THEN** the period counts one new risk

#### Scenario: A copied risk has a new identity

- **WHEN** a risk has a new `stableId` and its text differs only by case,
  spacing or Unicode form
- **THEN** it is not new

#### Scenario: The same text twice against one earlier risk

- **WHEN** a period holds two risks with the text of one earlier risk
- **THEN** one of them is new

#### Scenario: A reworded risk with a new identity

- **WHEN** a risk has a new `stableId` and a different wording
- **THEN** it counts as new

#### Scenario: Another product has the same text

- **WHEN** the only earlier risk with that text belongs to another product
- **THEN** the risk is new

#### Scenario: The identity was already there

- **WHEN** the previous period holds a risk with the same `stableId` and product
- **THEN** the risk is not new, whatever its text says now

#### Scenario: Another group's new risks stay hidden

- **WHEN** a session from one group reads history of a report that also holds
  another group's new risk
- **THEN** that risk is absent from every new risk count
