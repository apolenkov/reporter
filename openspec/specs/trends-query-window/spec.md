# trends-query-window

## Purpose

Define how the Trends page derives its query window, handles empty results, and exposes the latest table information first.

## Requirements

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

### Requirement: Trends charts show an explicit empty state for a window with no data

Each Trends chart MUST render a loud, explicit empty-state message when its
query window returns zero rows, instead of rendering blank or crashing.

#### Scenario: Traffic-light history has no periods in range

- **GIVEN** `trafficLightHistory` returns zero periods for the derived window
- **WHEN** the Trends page renders the traffic-light-history section
- **THEN** it shows "No published periods in range." instead of an empty or
  broken chart

#### Scenario: Lead velocity has no rows in range

- **GIVEN** `leadVelocity` returns zero rows for the derived window
- **WHEN** the Trends page renders the lead-velocity section
- **THEN** it shows "No velocity data in range." instead of an empty or
  broken chart

### Requirement: Trends tables expose the latest information first

At `/reports/trends`, Traffic-light history and Lead submissions MUST render
period columns newest first, immediately after the sticky project or lead
identity column. Period comparison MUST place Latest status immediately after
Project, followed by Previous status and the existing risk comparison columns.
The identity column MUST remain compact enough that the latest header and
complete status or submission cell are visible at 375 CSS pixels before
scrolling. Names MUST wrap, and internal table scrolling MUST have a visible
cue while preserving the named keyboard-focusable region.

This ordering MUST change presentation only. Traffic-light history MUST map
each displayed period to its original status index, and latest change markers
MUST still compare that period with its preceding chronological period. Lead
submissions headers and cells MUST use the same reversed render order without
mutating query results. Query windows, summaries, risk-change direction,
aggregation and original data order MUST remain unchanged. Returned period
metadata MUST follow the frozen publication range contract.

#### Scenario: A mobile reader opens populated Trends

- **WHEN** Traffic-light history or Lead submissions contains several periods at 375 CSS pixels
- **THEN** its first period header is the newest and the corresponding full cell is visible beside the name
- **AND** a visible cue explains how to reach the remaining columns

#### Scenario: Display order changes without changing a transition

- **GIVEN** a project's earlier and latest periods have different known statuses
- **WHEN** Traffic-light history renders newest first
- **THEN** each badge still belongs to its original period
- **AND** the latest marker retains its original Recovered or Slipped meaning

#### Scenario: Comparison shows latest status beside Project

- **WHEN** Period comparison renders its existing previous/latest pair
- **THEN** Latest status precedes Previous status with values aligned to those headers
- **AND** risk change remains latest minus previous

#### Scenario: A table has one or no period

- **WHEN** Traffic-light history or Lead submissions has one period or no rows
- **THEN** a single period retains its corresponding values without a fabricated previous-period marker
- **AND** the existing explicit empty state remains when there are no rows

### Requirement: Trends displays actual publication ranges with years

At `/reports/trends`, Traffic-light history headers, its latest-period summary,
Lead submissions headers, and the Period comparison explanation MUST display
both actual frozen dates with explicit years. Labels MUST describe Period or
Periods without assuming seven-day weeks. Manual ranges, including ranges
longer than the duration-setting limit of 31 days, MUST retain their dates.
The comparison explanation MUST use metadata from its response; missing sides
MUST show an empty date indication. Comparison queries MUST still select the
latest two chronological history end labels. Accessible table regions,
newest-first presentation, chronological cell alignment, and latest-minus-
previous risk direction MUST remain intact.

#### Scenario: Period duration and calendar boundaries vary

- **WHEN** published periods last 1, 7, 30, or 31 days, begin midweek, cross a month or year, or use the same month in different years
- **THEN** all Trends range labels show the actual start and end with unambiguous years

#### Scenario: Response metadata differs from the query end label

- **WHEN** comparison returns an admitted frozen snapshot's range
- **THEN** its explanation displays that returned range alongside its cells

### Requirement: Comparison Retry refreshes every failed dependency

Period comparison Retry MUST refetch each dependency currently in error independently and MUST NOT refetch a successful dependency.

#### Scenario: Both comparison dependencies fail

- **GIVEN** cached history and comparison results have both failed to refresh
- **WHEN** the user retries Period comparison
- **THEN** both failed queries are refetched once
