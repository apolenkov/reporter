## MODIFIED Requirements

### Requirement: Trends tables expose the latest information first

At `/reports/trends`, Status history and Lead submissions MUST render
period columns newest first, immediately after the sticky project or lead
identity column. Period comparison MUST place Latest status immediately after
Project, followed by Previous status and the existing risk comparison columns.
The identity column MUST remain compact enough that the latest header and
complete status or submission cell are visible at 375 CSS pixels before
scrolling. Names MUST wrap, and internal table scrolling MUST have a visible
cue while preserving the named keyboard-focusable region.

This ordering MUST change presentation only. Status history MUST map
each displayed period to its original status index, and latest change markers
MUST still compare that period with its preceding chronological period. Lead
submissions headers and cells MUST use the same reversed render order without
mutating query results. Query windows, summaries, risk-change direction,
aggregation and original data order MUST remain unchanged. Returned period
metadata MUST follow the frozen publication range contract.

#### Scenario: A mobile reader opens populated Trends

- **WHEN** Status history or Lead submissions contains several periods at 375 CSS pixels
- **THEN** its first period header is the newest and the corresponding full cell is visible beside the name
- **AND** a visible cue explains how to reach the remaining columns

#### Scenario: Display order changes without changing a transition

- **GIVEN** a project's earlier and latest periods have different known statuses
- **WHEN** Status history renders newest first
- **THEN** each badge still belongs to its original period
- **AND** the latest marker retains its original Recovered or Slipped meaning

#### Scenario: Comparison shows latest status beside Project

- **WHEN** Period comparison renders its existing previous/latest pair
- **THEN** Latest status precedes Previous status with values aligned to those headers
- **AND** risk change remains latest minus previous

#### Scenario: A table has one or no period

- **WHEN** Status history or Lead submissions has one period or no rows
- **THEN** a single period retains its corresponding values without a fabricated previous-period marker
- **AND** the existing explicit empty state remains when there are no rows

### Requirement: Trends displays actual publication ranges with years

At `/reports/trends`, Status history headers, its latest-period summary,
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
