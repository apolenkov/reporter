## MODIFIED Requirements

### Requirement: Trends page query window is derived from the current date

The Trends page SHALL derive its `trafficLightHistory` and `leadVelocity`
query window from the current date at request time, not from a hardcoded
calendar range. By default the window MUST be a rolling 12 weeks (84 days)
ending on the current date. A `range=year` value in the page address MUST
select a rolling 12 months ending on the current date instead; an absent,
duplicate or unknown value MUST fall back to 12 weeks. The selected range MUST
stay in the page address when the reader switches between the 12-week default
and the year. The rolling window MUST remain valid across calendar-year
boundaries and leap days.

#### Scenario: Window rolls forward with the current date

- **GIVEN** any current date
- **WHEN** the Trends page loads without a range choice
- **THEN** `periodFrom` and `periodTo` are computed as a rolling 12-week span
  ending on the current date, not read from a fixed constant

#### Scenario: Default window is twelve weeks

- **WHEN** the Trends page loads without a `range` address value
- **THEN** `periodFrom` is 84 days before `periodTo`, which is the current date

#### Scenario: Year is chosen by the button and kept in the address

- **WHEN** the reader chooses the Year button
- **THEN** the page address carries `range=year`
- **AND** the derived window covers 12 months back from the current date
- **AND** returning to 12 weeks removes the year choice

#### Scenario: Window stays valid across calendar years

- **GIVEN** the current date is 2027-06-01
- **WHEN** the Trends page loads with `range=year`
- **THEN** the derived window covers 2026-06-01 through 2027-06-01 and still
  includes reports published in that span

#### Scenario: Comparison query falls back to the same derived window

- **GIVEN** fewer than two published periods exist, so `latestPeriodPair`
  resolves `null`
- **WHEN** the period-comparison query builds its fallback bounds
- **THEN** it uses the same derived rolling window selected by the page and no
  fixed calendar bounds
