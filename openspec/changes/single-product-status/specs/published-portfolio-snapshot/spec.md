## MODIFIED Requirements

### Requirement: Published portfolio totals are counted once per distinct product

`computePortfolioOverviewFromReadSections` MUST fold every occurrence of a
product across a report's sections into a single effective status before
counting, and MUST increment `totals[status]` exactly once per distinct
`projectId`. It MUST NOT increment `totals` once per (section, project)
occurrence. The effective status of a section's product comes from the single rule
of `status-risk-unification` when the report is published and is frozen with the
snapshot; reading a published snapshot MUST NOT derive it again.

#### Scenario: A product co-owned by two lead sections is counted once

- **GIVEN** two lead sections that both reference the same product
  (`projectId`), one with an effective status of `green` and the other `red`
- **WHEN** `computePortfolioOverviewFromReadSections` computes the
  portfolio totals
- **THEN** the product contributes to exactly one of `totals.green`,
  `totals.yellow`, `totals.red` (the worst of the two statuses), not both
- **AND** `totals.green + totals.yellow + totals.red` equals the number of
  distinct products with a non-null effective status, matching the count of
  cards `buildPortfolioProductsFromSnapshotSections` returns for the same
  sections
