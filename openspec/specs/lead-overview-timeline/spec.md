# lead-overview-timeline Specification

## Purpose

Keeps the temporal columns of the Lead Overview truthful: they read authoritative period sources, state their emptiness in plain language, and match their source counts.

## Requirements

### Requirement: Temporal columns MUST use authoritative period sources

Every reporting unit MUST expose three columns that the specifications call
`Previously planned`, `Current week`, and `Next week`. Their headings read
`Last week`, `This week` and `Next week`. `Previously planned` MUST contain next-period commitments from the
immediate predecessor of the selected period: `type=next` items and independently
stored nonblank `nextStepText` on Current items. For a Current item's commitment,
the column MUST show the next-step text, not its previous reported result.
Cancelled predecessor records MUST remain visible as historical resolutions,
not active commitments. A valid immutable published
snapshot is authoritative; when none exists, a submitted live section MAY be
used. Draft predecessor content and the selected period's `carriedOver` subset
MUST NOT be presented as the complete prior plan. Current MUST use the selected
section's `type=current` results. Next MUST use its `type=next` items and separate
Current-item next commitments. Projecting a commitment MUST preserve the Current
result and stable lineage without creating a second editable occurrence. Each
column MUST show its real period range or an explicit unavailable state.

On the editable lead week page the `Previously planned` column is not rendered in the unit cards; prior plans are answered on the `Last week` tab, and the prior-plan source and answer progress are stated below the cards. Read-only reports keep all three columns.

#### Scenario: The predecessor is published

- **WHEN** the immediate prior period has a valid published snapshot containing the lead's section
- **THEN** Previously planned renders that frozen section's next-period commitments and historical resolutions
- **AND** later live-table changes cannot alter the rendered prior plan

#### Scenario: A current result has an independent next commitment

- **WHEN** a selected Current item contains both a reported result and nonblank `nextStepText`
- **THEN** Current week shows the result and Next week shows the separate commitment
- **AND** both projections retain the same stable lineage and one editable occurrence
- **AND** the authoritative successor's Previously planned column uses the commitment text rather than repeating the result

#### Scenario: Only a predecessor draft exists

- **WHEN** the immediate prior period has no published snapshot and the lead's section is draft
- **THEN** Previously planned shows an explicit unavailable state
- **AND** no draft item is represented as an agreed plan

#### Scenario: Current work was not in the prior plan

- **WHEN** a current item has no matching prior planned stable identity
- **THEN** Current week marks it as unplanned
- **AND** the item remains visible exactly once

### Requirement: Timeline grid omits leading left border on the first column

At intermediate and wide viewports (`md` and up), the 3-column timeline grid MUST NOT render a left border on its first column ("Previously planned"), preserving separator borders between columns without adding an outer border to the container.

#### Scenario: Status overview timeline columns rendered at md

- **WHEN** the status overview timeline header or lineage row renders at `md`
- **THEN** the first column has no left border
- **AND** the second and third columns retain `border-l`

### Requirement: Temporal source counts equal their rendered column items

Each temporal source count MUST equal the number of item rows rendered in the
corresponding column across all reporting units, including intentionally
visible resolved history. A source count MUST NOT re-derive membership with a
different filter than the rendered columns use.

#### Scenario: Resolved rows remain visible

- **GIVEN** a resolved item rendered in a temporal column
- **WHEN** the source counts are projected
- **THEN** that column's count includes the resolved row

### Requirement: Empty temporal cells stay empty and name their week

Status Overview MUST leave an empty cell visually empty, without a dash, and give it a screen-reader description that names its week, `No entry in` followed by the column label. When the grid is narrower than 1087 px, one set of `Reporting week` tabs for the whole grid MUST name the three weeks and each known date range, and empty cells MUST NOT repeat them. Empty cells MUST NOT render create controls; creation for an editable week stays reachable from the entry input of the reporting unit for that week, and historical and read-only views MUST expose no write controls.

On the editable lead week page each card shows the `This week` and `Next week` columns with their own entry input and MUST NOT render the grid-wide `Reporting week` tabs.

#### Scenario: A temporal cell has no content

- **WHEN** a Last week, This week, or Next week desktop cell has no item
- **THEN** it shows no text or dash and a screen reader hears `No entry in` and the column label
- **AND** no edit, next-step or Add control exists inside the empty cell
- **AND** historical and read-only views expose no write controls

#### Scenario: Weeks are named once on mobile

- **WHEN** a grid narrower than 1087 px contains empty temporal cells
- **THEN** one set of `Reporting week` tabs names the three weeks and each known date range
- **AND** the empty cells do not repeat the dates or name each empty period
