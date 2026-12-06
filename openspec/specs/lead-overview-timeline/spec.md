# lead-overview-timeline Specification

## Purpose

Keeps the temporal columns of the Lead Overview truthful: they read authoritative period sources, state their emptiness in plain language, match their source counts, and show the entire timeline of an expanded reporting unit.

## Requirements

### Requirement: Temporal columns MUST use authoritative period sources

Every reporting unit MUST expose `Previously planned`, `Current week`, and
`Next week`. `Previously planned` MUST contain next-period commitments from the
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

### Requirement: Empty temporal cells MUST state their emptiness in plain language

Status Overview MUST show empty desktop cells as `—` plus sr-only `No item in this period`, with the dash hidden from assistive technology. On mobile, one plain-language line per unit MUST state that other periods are empty, without naming each empty period or repeating dates. Empty cells MUST NOT render create controls; creation for an empty editable period stays reachable from the unit header Add item control, including for an entirely empty unit on mobile.

#### Scenario: A temporal cell has no content

- **WHEN** a Previously planned, Current week, or Next week desktop cell has no item
- **THEN** it shows `—` visually and `No item in this period` to a screen reader
- **AND** no edit, next-step or Add control exists inside the empty cell
- **AND** historical and read-only views expose no write controls

#### Scenario: Empty periods are compacted on mobile

- **WHEN** a mobile reporting unit contains empty temporal cells
- **THEN** one plain-language line states that other periods are empty, such as `No items in other periods`
- **AND** individual empty lanes remain collapsed and do not repeat dates or name each empty period
- **AND** the unit header Add item control stays visible, also when the unit has no items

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

### Requirement: Expanded reporting units show their entire timeline

A Lead MUST see all rows of an expanded product or activity, including unanswered plans. Every desktop column MUST retain its week heading while the grid scrolls. A gap between records MUST remain visually empty and expose the week-specific empty description to screen readers. These presentation rules supersede the two-row preview and visible dash of the earlier quick-entry layout. The wide product header MUST group the status, record counts and creation action on one line when space permits.

#### Scenario: A product has five timeline rows

- **WHEN** its unit is expanded
- **THEN** all five rows are visible without another disclosure and the three week columns stay aligned
- **AND** collapsing the unit removes its body from keyboard navigation

#### Scenario: A Lead works through last week's plans

- **WHEN** three plans have one answered outcome
- **THEN** the progress strip shows one of three answered and links to the first of the two remaining plans
- **AND** each answer applies to a single plan
