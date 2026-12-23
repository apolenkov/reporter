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
