# viewer-report-navigation Specification

## Purpose

Define the viewer's Status entry and read-only report surface. Status resolves to
the current allowed report, while the live current-period view defaults to
submitted sections and may explicitly reveal all authorized sections.

## Requirements

### Requirement: Viewer has a primary entry to the Status target it can see

The system SHALL give a viewer a primary navigation entry (labeled "Status") that
resolves to the **Status target** containing a viewer-visible section, rendered
read-only at `/reports/[reportId]`. The Status target MUST be the **current editable
period** — the single newest non-archived `open` / `reopened` report with
`periodStart <= now` (the same id the read gate authorizes) — when that exact report
has a viewer-visible section; otherwise the newest `published` report that has a
viewer-visible section. The resolver MUST NOT search older editable periods for a
visible one, because the gate authorizes only the current editable id; routing to an
older editable report would produce a target the gate rejects. When neither matches,
the entry MUST resolve to an empty state — never an error, a content-less period, an
archived-open period, or a scheduled-future period. The published fallback MUST be
group-scoped (the newest _visible_ published report, not the globally newest). The
existing History entry MUST remain available alongside it, and the entry MUST be a
stable server-resolved target (the `/reports/latest` redirect), never a hard-coded
report id or the head-only `/head/report` surface.

#### Scenario: Current open period opens read-only

- **GIVEN** a viewer whose current `open` period has a viewer-visible section
- **WHEN** the viewer activates the Status entry
- **THEN** that period opens at `/reports/[reportId]` in read-only mode
- **AND** no editing, publishing, or lifecycle control is rendered

#### Scenario: Current editable not visible falls back to the newest visible published

- **GIVEN** the current editable period has no viewer-visible section (or no
  editable period exists), but an older published report has one
- **WHEN** the viewer activates the Status entry
- **THEN** that older viewer-visible published report opens read-only
- **AND** the globally-newest published report (visible to no one in the viewer's
  groups) is NOT the target

#### Scenario: An older visible editable period is not targeted over the current one

- **GIVEN** the current (newest) editable period has no viewer-visible section, but
  an OLDER editable period does
- **WHEN** the viewer activates the Status entry
- **THEN** the older editable period is NOT the target (the gate authorizes only the
  current editable id)
- **AND** the entry resolves to the newest visible published report or the empty
  state instead

#### Scenario: No visible report yet

- **GIVEN** a viewer whose accessible groups have no period with a viewer-visible
  section
- **WHEN** the viewer activates the Status entry
- **THEN** an empty state says that the report appears once an administrator opens the week and a Reporter submits a report
- **AND** the viewer can open History without a new report query
- **AND** no scheduled-future or non-visible period is exposed

#### Scenario: History remains available and lists only openable reports

- **GIVEN** the viewer navigation
- **WHEN** the viewer surface renders
- **THEN** both the Status entry and the History entry are present
- **AND** the viewer's History lists only `published` reports (a reopened period,
  whose companion publication status is still "published", does not appear as
  an unopenable row)

### Requirement: Viewer reads the Status target live, gated published-or-current

The system SHALL let a viewer read a report if and only if its
`periodStatus === "published"` OR it is the **current editable period** — the single
newest non-archived `open` / `reopened` report with `periodStart <= now`, with NO
published fallback; every other period MUST be rejected as not-found. The
current-editable id MUST be resolved no earlier than the report fetch, so that an
`open → published` race rejects (the Status entry may resolve again) and a
newly-created period likewise fails closed — the race resolves
toward not-found, never toward exposure or a stale live model. On a period the viewer may
read, the viewer MUST see the same content the head sees on that period —
including unsubmitted **draft** sections only when the viewer explicitly chooses
Show all — scoped to the viewer's `ViewerGroupAccess` groups and rendered strictly
read-only. A non-current `open` /
`reopened` period, or a scheduled-future period (`periodStart > now`), requested by
explicit id MUST be rejected, so the live read cannot probe arbitrary periods. A
viewer with no group access MUST see nothing (zero-row scope), never another group's
content.

The read-only Head and viewer report surfaces MUST exclude incomplete risks and decisions before deriving statuses and aggregates, including when Show all displays unsubmitted sections. They MUST display an omission notice scoped to the sections shown and authorized, separate from pending-section counts. Published notices use frozen metadata; legacy snapshots without it keep an unknown state rather than zero and show no notice, because incomplete records could not be stored before the metadata existed. No inaccessible section’s omissions or draft text are disclosed.

#### Scenario: Viewer sees a submitted section in the current open period

- **GIVEN** a lead in the viewer's group has submitted a section in the current
  `open` period
- **WHEN** the viewer opens that period
- **THEN** the submitted section's content is shown read-only

#### Scenario: Viewer sees an unsubmitted draft in the current open period

- **GIVEN** a lead in the viewer's group has draft (unsubmitted) content in the
  current `open` period
- **WHEN** the viewer opens that period with the default submission filter
- **THEN** the draft content is hidden

#### Scenario: Viewer can explicitly show all current sections

- **GIVEN** the viewer is on the live current period and has authorized draft
  sections
- **WHEN** the viewer activates the Show all submission-state control
- **THEN** those draft sections are shown read-only
- **AND** the control is unavailable for published snapshots

#### Scenario: A reopened current period shows live content, not a blank

- **GIVEN** the current period is a previously published period the head has
  reopened (its sections reset to draft, text intact)
- **WHEN** the viewer opens it with the default submission filter
- **THEN** the reset draft sections remain hidden
- **WHEN** the viewer activates Show all
- **THEN** the live section content is shown read-only
- **AND** the report does not appear empty while Show all is active

#### Scenario: A non-current period is rejected by explicit id

- **GIVEN** an `open` / `reopened` period that is not the current one, or a
  scheduled-future period
- **WHEN** a viewer requests it by explicit `reportId`
- **THEN** the request is rejected as not-found

#### Scenario: An archived-open period is rejected

- **GIVEN** an archived report still carrying `periodStatus = "open"` (the admin
  archive path does not force `periodStatus`)
- **WHEN** a viewer requests it by explicit `reportId`
- **THEN** the request is rejected as not-found (it is not the current editable
  period, which is non-archived)

#### Scenario: A past published period is readable

- **GIVEN** a past `published` (or archived-published) report with a viewer-visible
  section
- **WHEN** the viewer opens it
- **THEN** its published snapshot is shown read-only

#### Scenario: Viewer with no group access sees an empty current report

- **GIVEN** a viewer with no `ViewerGroupAccess` rows
- **WHEN** the viewer opens the globally current editable report
- **THEN** the current-period gate admits the report but its scoped content is
  empty
- **AND** no content from other groups is revealed

#### Scenario: Viewer with no group access cannot address a published report

- **GIVEN** a viewer with no `ViewerGroupAccess` rows
- **WHEN** the viewer opens a published report by explicit id
- **THEN** report-level admission returns `NOT_FOUND` rather than an empty
  report envelope
- **AND** the Status target resolves to the empty state without revealing
  whether an inaccessible report exists

#### Scenario: A race not-found recovers once through the Status entry

- **GIVEN** a viewer on the Summary report (`?source=status&recovery=0`) whose open
  period is published mid-view, yielding a `NOT_FOUND`
- **WHEN** the report route handles that `NOT_FOUND`
- **THEN** it redirects once to `/reports/latest?recovery=1`, which re-resolves and
  lands on the now-published snapshot at `?source=status&recovery=1`
- **AND** a further `NOT_FOUND` carrying `recovery=1`, or any `NOT_FOUND` without
  `source=status`, shows the terminal notice without redirecting (no loop)

#### Scenario: Show all includes a section but excludes incomplete records

- **GIVEN** an authorized unsubmitted section contains a complete decision and an incomplete blocked risk
- **WHEN** a viewer chooses Show all on the live report
- **THEN** the complete decision remains visible and the incomplete risk and its status floor are absent
- **AND** a separate scoped omission notice warns the report may be incomplete

#### Scenario: Notice does not disclose other groups

- **GIVEN** only an inaccessible group has incomplete records
- **WHEN** the viewer reads the report
- **THEN** neither its draft text nor its omission count or existence is exposed

#### Scenario: Published legacy omission state

- **WHEN** a viewer reads a legacy snapshot without omission metadata
- **THEN** the omission state is unknown, not zero, the snapshot is unchanged and no omission notice is shown

### Requirement: The viewer's period navigator reflects the addressed period, not the newest

The `PeriodNavigator` rendered on the viewer's read-only report surface (`/reports/[reportId]`) MUST resolve its selected/current period from the addressed `reportId`, not from parsing the URL pathname against a route-scheme regex that does not cover the viewer's route shape. When the navigator is given the addressed period id directly, that id MUST take precedence for the trigger label, the listbox's highlighted option, and the Prev/Next targets.

#### Scenario: Viewer opens an older period via History

- **GIVEN** a viewer with 2+ published periods in an accessible group opens
  a period that is not the newest
- **WHEN** the read-only report surface renders its period navigator
- **THEN** the trigger label and listbox highlight match the opened period
- **AND** Prev/Next navigate relative to the opened period, not the newest
  one

#### Scenario: Explicit dropdown selection is unaffected

- **GIVEN** the viewer's period navigator
- **WHEN** the viewer picks a period directly from the listbox
- **THEN** navigation lands on the picked period

### Requirement: Published document headers show publication state once

The shared read-only document surface at `/reports/[reportId]` MUST show one
visible publication-state indicator for a published report, through its
canonical report-header lifecycle badge. `ViewerAuthorityLabel` MUST NOT add a
second Published badge in document mode. Open and reopened working-report
authority context MUST remain visible, and Slides MUST retain their standalone
authority context when the document lifecycle badge is absent. Badge selection
MUST NOT change report lifecycle or access policy.

#### Scenario: A published report opens in document mode

- **WHEN** a visitor reads a published report at `/reports/[reportId]` in document mode
- **THEN** exactly one Published indicator appears in the header alongside its submission ratio

#### Scenario: Working or slide context is needed

- **WHEN** the read-only surface shows an open or reopened working report, or a published report in Slides
- **THEN** its existing working-report or standalone slide authority context remains visible

#### Scenario: Viewer successfully retries a failed report read

- **GIVEN** the viewer activates Retry after the document failed to load
- **WHEN** the report loads successfully
- **THEN** focus moves to the report heading unless the viewer has moved focus elsewhere

### Requirement: The menu highlights where the viewer came from

A report page opened through the Status entry MUST highlight Status. A report
page opened any other way MUST highlight History. The first breadcrumb link MUST
carry the same name as the menu entry it leads to.

#### Scenario: A viewer opens a past week

- **WHEN** a viewer opens a published report from History
- **THEN** History is the highlighted menu entry and the breadcrumb starts with History

#### Scenario: A viewer opens the current report

- **WHEN** a viewer activates Status and is redirected to the report
- **THEN** Status is the highlighted menu entry
- **AND** it stays highlighted when the viewer changes the view, the scope or the archive switch of that report

### Requirement: Slide keys work on entry

The deck SHALL handle Left, Right, Home and End without a preliminary click. Fields, menus and dialogs retain their keys.

#### Scenario: Slide keys work on entry

- **WHEN** a reader presses End directly after opening slides
- **THEN** the last slide appears without moving focus

### Requirement: Slide links preserve position

Reader slides SHALL use a one-based slide parameter and replace the current history entry. A scope change resets the selection. Mode changes retain it and unrelated filters.

#### Scenario: Slide links preserve position

- **WHEN** a reader opens a link beyond the last slide
- **THEN** the last slide is selected

### Requirement: Product disclosure survives a return

The reader SHALL remember product expansion and the submission filter for the same user and report across navigation and reloads in one tab. Other users MUST see their own preferences or the defaults. Only identifiers and display flags may be stored.

#### Scenario: Product disclosure survives a return

- **WHEN** a reader returns to a report after expanding a product
- **THEN** that product is open and other reports keep their own defaults

#### Scenario: Return from history to a draft

- **WHEN** a reader includes drafts, expands a product, visits History and goes back
- **THEN** the draft remains visible and expanded

#### Scenario: Reload and switch readers

- **WHEN** the reader reloads the same report
- **THEN** the same filter and product expansion still apply
- **AND** a different reader in that tab does not inherit either setting

### Requirement: Export availability is visible before publication

The reader SHALL show a disabled PDF control on unpublished weeks with a keyboard-accessible reason. Existing role restrictions remain in force.

#### Scenario: Export availability is visible before publication

- **WHEN** a reader opens a reopened report
- **THEN** the PDF control explains the publication prerequisite without starting an export

### Requirement: Reader group appears below the week

The report SHALL display the known session group below the title on screens narrower than xl without another request.

#### Scenario: Reader group appears below the week

- **WHEN** no group name is available
- **THEN** the header omits the group line
