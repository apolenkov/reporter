## MODIFIED Requirements

### Requirement: Document actions render on the page header line; the toolbar holds the context-control bar

Report document actions MUST occupy the header action group and context controls one bordered toolbar row, except on the lead week page and on the report and slides pages of the head and the viewer, which have no context toolbar: the week arrows sit beside the heading and the other context controls live in the menu beside it and in the tabs line below. Lead completion actions MUST render only in the header action group; there is no bottom rail or other second completion surface.

#### Scenario: the lead surface splits across the header and the toolbar

- **WHEN** a lead opens an editable report with archived history
- **THEN** the action group offers Slides, More report actions and Submit, rendered once
- **AND** fill from, the week picker, the archived filter, Report chat and Mine/Everyone scope are inside More report actions
- **AND** Retry appears in the state line only during autosave recovery

#### Scenario: the lead scrolls past the header

- **WHEN** a lead scrolls an editable report
- **THEN** on wide screens the week header stays at the top and on phones the action bar stays at the bottom
- **AND** no second Submit control appears

#### Scenario: the lead slides surface shows density and fullscreen in the trailing slot

- **WHEN** a lead opens Slides
- **THEN** the context toolbar trailing slot shows the "Show full screen" button
- **AND** there is no slide density or format control

#### Scenario: the head surface splits across the header and the toolbar

- **WHEN** a head opens review for an open period
- **THEN** PDF export and Publish occupy the header action group
- **AND** period arrows sit beside the week, the week list and archived filter are in the menu, and Product/Leads scope and Report/Slides are in the tabs line

#### Scenario: a published head period offers move-to-archive as a document action

- **WHEN** a head views a period eligible for Move this report to the archive
- **THEN** Archive remains a header document action separate from the context archive filter

#### Scenario: document and presentation controls follow the same split

- **WHEN** report controls are composed
- **THEN** Submit, Publish, Fill from, PDF export, Archive, and any eligible save/retry action stay outside the context bar
- **AND** period, archived filter, scope, mode, and fullscreen stay in that bar even if a setting is persisted

### Requirement: Lead toolbar clusters reflow before controls collide

The Lead Slides context toolbar MUST keep period navigation and archive controls as an
intrinsic leading cluster. Visibility, view mode and fullscreen MUST
share the remaining width as a trailing cluster and wrap within the same
bordered context bar before either cluster can overlap the other's interactive
area. Reflow MUST preserve DOM and keyboard order: period controls first, then
the trailing controls in their existing order.

#### Scenario: Hosted Lead Slides has constrained toolbar width

- **GIVEN** a long selected-period label
- **WHEN** the toolbar is rendered at 1024, 1440, 1728 or native 200% zoom
- **THEN** Next, Archive, Visibility, View and Fullscreen targets do not overlap
- **AND** every target remains reachable in the same logical Tab order

## ADDED Requirements

### Requirement: Slides of the head and the viewer share the report page header

The slides page of the head and of the viewer MUST show the header of the report
page (week, week arrows, menu, document actions, state line) and under it one line
without frame or background: Product/Leads tabs, Report and Slides link tabs with
the current one marked as the current page, and "Show full screen". The header and
its menu MUST NOT offer a second link to the slides. A viewer MUST NOT get publish
controls. The line MUST wrap on a narrow screen without sideways scrolling.

#### Scenario: slide controls wrap on a phone

- **WHEN** the toolbar wraps at 360 CSS pixels
- **THEN** the visible controls in adjacent rows remain at least 8 CSS pixels apart
- **AND** the loading layout reserves the same row spacing

#### Scenario: a head opens the slides

- **WHEN** a head opens the slides of an open period
- **THEN** the week is the heading and Publish is in the header
- **AND** the tabs line marks Slides as the current page and holds "Show full screen"

#### Scenario: a viewer opens the slides of a published week

- **WHEN** a viewer opens the slides of a published period
- **THEN** the header offers PDF export and no publish control
- **AND** the state line says when the report was published

#### Scenario: the period history does not load

- **WHEN** the period history fails to load on the slides page
- **THEN** the header says that the period history is unavailable

#### Scenario: the show is left

- **WHEN** the reader leaves the full screen with Esc
- **THEN** focus returns to "Show full screen"

### Requirement: Lead slide context controls share one toolbar row

At desktop width, the Lead report context toolbar MUST keep period and archive controls
in the left cluster and record visibility, labeled view mode and the "Show full screen"
button in the trailing cluster. The deck MUST NOT add a second row of controls between
the toolbar and the strip.

#### Scenario: Lead opens hosted slides

- **WHEN** a Lead opens slides mode for the addressed report
- **THEN** the context toolbar exposes visible desktop `Report` and `Slides` labels and
  one "Show full screen" button
- **AND** the strip follows the toolbar

## REMOVED Requirements

### Requirement: Lead slide context controls expose the working density choice

**Reason**: The Document/Presentation setting is removed.

**Migration**: See "Lead slide context controls share one toolbar row".

### Requirement: Segmented toolbar groups share one height

**Reason**: It described only the slide format toggle, which is removed.

**Migration**: None; the other groups keep the shared track.

## ADDED Requirements

### Requirement: The context toolbar is not a second document action surface

Completion actions MUST use Retry-only autosave recovery, not a permanent Save/Add
cluster. The context toolbar MUST NOT become a second document-action surface. Head
form view MUST be labeled Report, independently of its Read/Review interaction mode.

#### Scenario: a head opens the report view

- **WHEN** a head opens a report in Read or Review mode
- **THEN** the form view is labeled Report
