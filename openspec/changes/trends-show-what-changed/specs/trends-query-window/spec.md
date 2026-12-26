## MODIFIED Requirements

### Requirement: Trends page query window is derived from the current date

The Trends page SHALL use today's date in the organization's time zone as the
default end for both `trafficLightHistory` and `leadVelocity`. A single valid
`periodTo=YYYY-MM-DD` calendar date MUST anchor both windows exactly as
supplied, regardless of the reporting period length or publication date.
Missing, malformed or repeated values MUST use today. The server and client
MUST derive the same bounded window. Only published reports qualify.

The default span MUST be 12 weeks (84 days). A single `range=year` selects
12 calendar months. Missing, duplicate or unknown ranges MUST use 12 weeks.
Changing the range MUST preserve the selected end date in the address.
The rolling window MUST remain valid across calendar years and leap days.

#### Scenario: Dashboard opens a previous week

- **GIVEN** today is 2026-12-23 and the dashboard links to `periodTo=2026-07-19`
- **WHEN** the reader opens Trends
- **THEN** both queries cover 2026-04-26 through 2026-07-19
- **AND** choosing Year keeps 2026-07-19 as the end

#### Scenario: A report published on Friday ends on Sunday

- **GIVEN** the organization publishes the July 13–19 report on Friday, 2026-07-17
- **WHEN** the dashboard opens Trends with `periodTo=2026-07-19`
- **THEN** both queries include the published report through the end of Sunday

#### Scenario: A fourteen-day period extends beyond the current week

- **GIVEN** the July 13–26 report is published on July 17, 2026
- **WHEN** the dashboard opens Trends with `periodTo=2026-07-26`
- **THEN** both queries cover 2026-05-03 through 2026-07-26
- **AND** choosing Year changes the start to 2025-07-26 and keeps the end

#### Scenario: Invalid end falls back to today

- **GIVEN** today is 2026-01-01 in the organization
- **WHEN** `periodTo` is 2025-02-29 or appears more than once
- **THEN** both queries end on 2026-01-01

#### Scenario: Window rolls forward with the current date

- **GIVEN** any current date and no periodTo parameter
- **WHEN** the Trends page loads without a range choice
- **THEN** `periodFrom` and `periodTo` are computed as a rolling 12-week span
  ending on the current date, not read from a fixed constant

#### Scenario: Default window is twelve weeks

- **WHEN** the Trends page loads without range or periodTo parameters
- **THEN** `periodFrom` is 84 days before `periodTo`, which is the current date

#### Scenario: Year is chosen by the button and kept in the address

- **WHEN** the reader chooses the Year button
- **THEN** the page address carries `range=year`
- **AND** the derived window covers 12 months back from the selected end
- **AND** returning to 12 weeks removes the year choice

#### Scenario: Window stays valid across calendar years

- **GIVEN** the current date is 2027-06-01
- **WHEN** the Trends page loads with only `range=year`
- **THEN** the derived window covers 2026-06-01 through 2027-06-01 and still
  includes reports published in that span

#### Scenario: Comparison query falls back to the same derived window

- **GIVEN** fewer than two published periods exist, so `latestPeriodPair`
  resolves `null`
- **WHEN** the period-comparison query builds its fallback bounds
- **THEN** it uses the same derived rolling window selected by the page and no
  fixed calendar bounds
