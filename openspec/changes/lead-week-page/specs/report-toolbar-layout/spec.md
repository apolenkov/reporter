## MODIFIED Requirements

### Requirement: Document actions render on the page header line; the toolbar holds the context-control bar

Report document actions MUST occupy the header action group and context controls one bordered toolbar row, except on the lead week page, which has no context toolbar: the week arrows sit beside the heading and the other context controls live in `More report actions`. Lead completion actions MUST render only in the header action group; there is no bottom rail or other second completion surface. Completion actions MUST use Retry-only autosave recovery, not a permanent Save/Add cluster. The context toolbar MUST NOT become a second document-action surface. Head form view MUST be labeled Report, independently of its Read/Review interaction mode.

#### Scenario: the lead surface splits across the header and the toolbar

- **WHEN** a lead opens an editable report with archived history
- **THEN** the action group offers Slides, More report actions and a single completion button (`What to fix` while blocked, otherwise `Submit`)
- **AND** fill from, the week picker, the archived filter, Report chat and Mine/Everyone scope are inside More report actions
- **AND** Retry appears in the state line only during autosave recovery

#### Scenario: the lead scrolls past the header

- **WHEN** a lead scrolls an editable report
- **THEN** on wide screens the week header stays at the top and on phones the action bar stays at the bottom
- **AND** no second completion control appears

#### Scenario: the lead slides surface shows density and fullscreen in the trailing slot

- **WHEN** a lead opens Slides
- **THEN** the context toolbar trailing slot shows Document/Presentation density and fullscreen

#### Scenario: the head surface splits across the header and the toolbar

- **WHEN** a head opens review for an open period
- **THEN** PDF export and Publish & lock occupy the header action group
- **AND** period navigation, archived filter, Product/Leads scope, and Report/Slides mode occupy the single context row

#### Scenario: a published head period offers move-to-archive as a document action

- **WHEN** a head views a period eligible for Move this report to the archive
- **THEN** Archive remains a header document action separate from the context archive filter

#### Scenario: document and presentation controls follow the same split

- **WHEN** report controls are composed
- **THEN** Submit, Publish & lock, Fill from, PDF export, Archive, and any eligible save/retry action stay outside the context bar
- **AND** period, archived filter, scope, mode, density, and fullscreen stay in that bar even if a setting is persisted

### Requirement: Lead completion handoff MUST share canonical action state

Lead completion presentations MUST share canonical autosave, Submit, eligibility, and review state without duplicate handlers. Visibility handoff MUST use the latest header visibility observation; observer absence MUST leave header actions usable. Neither presentation MUST add a global quick-add control. Retry focus recovery MUST follow `lead-report-controls-integrity`.

#### Scenario: Header visibility observations are coalesced

- **WHEN** one observer batch includes multiple visibility changes for the header sentinel
- **THEN** the last observation determines the active completion presentation
- **AND** both presentations consume the same eligibility, review count, and canonical handlers

#### Scenario: Header observation is unavailable

- **WHEN** no header sentinel or IntersectionObserver is available
- **THEN** header actions remain usable instead of disappearing

### Requirement: Lead toolbar clusters reflow before controls collide

The Lead Slides context toolbar MUST keep period navigation and archive controls as an
intrinsic leading cluster. Visibility, view mode, density and fullscreen MUST
share the remaining width as a trailing cluster and wrap within the same
bordered context bar before either cluster can overlap the other's interactive
area. Reflow MUST preserve DOM and keyboard order: period controls first, then
the trailing controls in their existing order.

#### Scenario: Hosted Lead Slides has constrained toolbar width

- **GIVEN** a long selected-period label and either Document or Presentation density
- **WHEN** the toolbar is rendered at 1024, 1440, 1728 or native 200% zoom
- **THEN** Next, Archive, Visibility, View, Density and Fullscreen targets do not overlap
- **AND** every target remains reachable in the same logical Tab order
