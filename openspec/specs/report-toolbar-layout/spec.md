# report-toolbar-layout Specification

## Purpose

Organize report header actions and context controls into stable, accessible groups that remain reachable across roles, view modes and period states. Width-adaptive composition, period-control stacking and sticky scroll offsets live in `report-toolbar-responsive`.

## Requirements

### Requirement: Head desktop headers keep document actions right-aligned

The Head form and slides headers MUST use a stable desktop title/action layout in which the title, status, and department context occupy the flexible left column while `Document actions` occupy the intrinsic right column. A long context label MUST NOT wrap the complete action group onto a new left-aligned row. The acknowledgement control MUST NOT render in the header document-action group; it renders after the report content.

#### Scenario: Publish is unavailable for the active report

- **WHEN** the Head report has no submitted section and the department context is long
- **THEN** the disabled `Nothing to publish` control remains right-aligned in the document-action column
- **AND** the disabled primary continues to expose its publish precondition
- **AND** the acknowledgement control is not in the header document-action group

### Requirement: Head slide context controls occupy one compact toolbar row

At desktop width, period/archive controls MUST remain the left cluster and
Product/Leads scope, the Head fullscreen toggle in Slides mode, and view mode
MUST remain the right cluster of the single report context toolbar. Head MUST
NOT render a density control. The fullscreen toggle MUST be adjacent to the
scope controls and MUST use the shared fullscreen affordance. Head view-mode
labels MUST be Report / Slides, not Edit / Slides.

#### Scenario: Head opens Slides

- **WHEN** the Head opens Slides mode
- **THEN** the context toolbar contains period/archive controls, Product/Leads,
  one fullscreen toggle, and the Report/Slides view mode in one row
- **AND** no `Slide density` control is present
- **AND** the active deck does not render a second fullscreen toggle

#### Scenario: Head opens Leads presentation

- **WHEN** the Head selects Leads scope in Slides mode
- **THEN** period/archive, scope, fullscreen, and view controls remain in the
  single context toolbar
- **AND** the next deck row is the lead carousel rather than a second
  mode-control row

### Requirement: Lead slide context controls expose the working density choice

At desktop width, the Lead report context toolbar MUST keep period/archive controls in the left cluster and record visibility, labeled view mode, density, and fullscreen controls in the trailing cluster. The working Document/Presentation density choice MUST NOT render as a second hosted deck row, while standalone Lead decks MAY keep their local density toolbar.

#### Scenario: Lead opens hosted slides

- **WHEN** a Lead opens slides mode for the addressed report
- **THEN** the context toolbar exposes visible desktop `Report` and `Slides` labels
- **AND** exactly one Document/Presentation density control is present across the report context and deck
- **AND** the existing fullscreen control remains available

### Requirement: The document-action row uses an accent hierarchy with a single forward primary

Report document-action groups MUST reserve resting solid brand accent for at most one available forward commit. Other actions and reversal controls MUST use lesser neutral/outline treatment. Context controls MUST have no solid brand-accent fill. A rendered in-flight save/retry control MAY use transient accent busy styling without becoming another resting primary.

#### Scenario: a published head period shows the reversal as non-accent

- **WHEN** a head views a published period whose primary action is Reopen
- **THEN** Reopen uses neutral/outline treatment rather than resting solid brand accent

#### Scenario: a submitted lead section shows the reversal as non-accent

- **WHEN** a submitted lead section offers Request reopen
- **THEN** it uses neutral/outline treatment rather than resting solid brand accent

#### Scenario: the context bar uses no brand-accent fill

- **WHEN** the context bar renders segmented toggles
- **THEN** its active segment uses neutral foreground fill
- **AND** no context control uses solid brand accent

#### Scenario: Retry is busy while Submit remains the forward commit

- **WHEN** a visible completion Retry is saving
- **THEN** its accent spinner treatment is temporary and full opacity
- **AND** Submit remains the sole resting forward primary

### Requirement: Toolbar row composition adapts to role and period state without losing positional stability

Report controls MUST adapt to role and lifecycle eligibility while surviving controls retain stable positions. Read-only Lead periods MUST hide mutating actions; submission MUST replace the forward slot with its reversal. Viewer and Lead preview MUST expose no commit control. Status indicators MUST remain header labels outside action/context groups. Lead save recovery MUST follow Retry-only completion rules.

#### Scenario: a lead views a locked past period

- **WHEN** a lead opens a read-only past period
- **THEN** Save/Retry, Submit, and Fill from are absent
- **AND** the context bar still allows period navigation

#### Scenario: a viewer opens a published report

- **WHEN** a viewer opens a published report through the shared page
- **THEN** its action group shows only PDF export without Save, Retry, Submit, or Publish
- **AND** submitted-count status remains outside the action group
- **AND** viewer Back to Archive navigation remains in the context bar

#### Scenario: submission and preview retain their role boundaries

- **WHEN** a lead submits or opens the read-only preview
- **THEN** submission hides Retry and replaces Submit with the eligible reversal without reordering survivors
- **AND** preview has no commit control and keeps its existing outer-header navigation outside the shared toolbar
- **AND** autosave time, submitted count, publish preconditions, and department labels stay outside document/context action groups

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
- **THEN** PDF export and Publish occupy the header action group
- **AND** period navigation, archived filter, Product/Leads scope, and Report/Slides mode occupy the single context row

#### Scenario: a published head period offers move-to-archive as a document action

- **WHEN** a head views a period eligible for Move this report to the archive
- **THEN** Archive remains a header document action separate from the context archive filter

#### Scenario: document and presentation controls follow the same split

- **WHEN** report controls are composed
- **THEN** Submit, Publish, Fill from, PDF export, Archive, and any eligible save/retry action stay outside the context bar
- **AND** period, archived filter, scope, mode, density, and fullscreen stay in that bar even if a setting is persisted

### Requirement: The header action group and the context bar are accessible as labeled groups with a stable focus order

The report surface MUST expose the header action group and the context-control
bar as distinct accessible groups and MUST keep keyboard focus moving through the
header actions before the context controls.

1. The header line's document-action group MUST carry an accessible group name
   (e.g. `role="group" aria-label="Document actions"`) and the bordered toolbar
   MUST carry its own (e.g. `aria-label="Context controls"`), so the split is not
   conveyed by placement or colour alone.
2. Every icon-only control MUST expose its declared `aria-label` and tooltip.
3. Keyboard focus order MUST traverse the header action group, then the context
   bar — satisfied by the header preceding the toolbar in the DOM.

#### Scenario: a keyboard user tabs through the surface

- **WHEN** a keyboard user tabs into the report surface
- **THEN** focus visits the header document-action controls before the context
  bar controls
- **AND** the header action group and the context bar each expose an accessible
  group name

### Requirement: The lead document-action group holds no quick-add control

The Lead document-action group MUST contain Fill from and eligible Submit/reversal actions, plus Retry only for autosave recovery. Record creation MUST stay with the reporting-unit header Add item controls and the Risks/Decisions sections, not a report-header quick-add. Report/Slides switching MUST retain action order; read-only past periods MUST hide mutating actions.

#### Scenario: switching Report to Slides keeps the document actions

- **WHEN** a lead switches Report to Slides on an editable section
- **THEN** Fill from, any eligible Retry, and Submit keep their relative order and shared state
- **AND** no report-header `+ Add item` control or permanent Save appears

#### Scenario: a read-only past period hides the mutating actions

- **WHEN** the lead opens a read-only past period
- **THEN** Save/Retry, Submit, and Fill from are hidden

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

### Requirement: Lead read-only state is stated in the header

When the lead report cannot be edited and the section is not submitted, the
header MUST show a "Read-only" badge in place of the autosave badge and the
subtitle "Read-only report and status context.". An editable report MUST keep
the autosave badge and the subtitle "Your report draft and status context.".
Mutating document actions MUST stay hidden while the report is read-only.
A Submitted or Read-only badge MUST outrank the "Unsaved update" badge of an
open update, so a locked section never reads as editable.

#### Scenario: a past period is opened

- **WHEN** a lead opens a report that is read-only and not submitted
- **THEN** the header shows the "Read-only" badge and the read-only subtitle
- **AND** no autosave badge or Fill from control is rendered

#### Scenario: an open update outlives a locked section

- **GIVEN** an update is open in Overview
- **WHEN** the section becomes submitted or read-only
- **THEN** the header shows "Submitted" or "Read-only" respectively
- **AND** it does not show "Unsaved update"

### Requirement: Reasons for unavailable toolbar controls are reachable by mouse, keyboard and touch

A toolbar control that is unavailable for a stated reason (Fill from segments
and Report chat) MUST use `aria-disabled` instead of `disabled`, so it stays
focusable. Its reason MUST be shown on hover, on focus, and on click or tap of
the control; activating the control MUST NOT run its action. The control MUST
reference the same reason text through `aria-describedby`.

#### Scenario: a blocked control is tapped

- **WHEN** a touch user taps an unavailable Fill from segment or Report chat
- **THEN** the reason is visible
- **AND** no confirmation dialog or chat sheet opens

#### Scenario: no past report can be filled from

- **WHEN** the lead has no submitted past report
- **THEN** the Fill from main segment is unavailable and focusing or clicking it shows "No submitted past report to fill from."

### Requirement: Lead completion handoff MUST share canonical action state

Lead completion presentations MUST share canonical autosave, Submit, eligibility, and review state without duplicate handlers. Visibility handoff MUST use the latest header visibility observation; observer absence MUST leave header actions usable. Neither presentation MUST add a global quick-add control. Retry focus recovery MUST follow `lead-report-controls-integrity`.

#### Scenario: Header visibility observations are coalesced

- **WHEN** one observer batch includes multiple visibility changes for the header sentinel
- **THEN** the last observation determines the active completion presentation
- **AND** both presentations consume the same eligibility, review count, and canonical handlers

#### Scenario: Header observation is unavailable

- **WHEN** no header sentinel or IntersectionObserver is available
- **THEN** header actions remain usable instead of disappearing

### Requirement: The lead report actions stay disabled while an unsaved update is open

While the Lead form has an unsaved update open, the report header MUST
disable the report actions fieldset, including `Request reopen` when
present. The fieldset MUST show the hint "Save or discard the open change
before using report actions." while pending input keeps the actions
disabled. Disabling the actions MUST NOT discard the update's entered data.
The header badges continue to follow "Lead read-only state is stated in the
header".

#### Scenario: an open update disables the report actions

- **WHEN** the lead opens an unsaved update in the Overview
- **THEN** the report actions fieldset and its controls, including `Request reopen` when present, are disabled
- **AND** the hint "Save or discard the open change before using report actions." is shown next to the actions

#### Scenario: saving or cancelling the update restores the report actions

- **WHEN** the lead saves or cancels the open update
- **THEN** pending input no longer disables the fieldset, and each action follows its own availability rules
- **AND** the report actions hint disappears

#### Scenario: the entered update data survives while the actions are disabled

- **WHEN** an open update keeps the report actions disabled
- **AND** the lead has entered text into the update
- **THEN** the entered text remains in the open update

### Requirement: The report page MUST keep its controls in the header and tabs

The head's and observer's report in document view MUST NOT render the bordered context toolbar. Period
arrows, `Slides`, the "more" menu (week list and archived periods) and the `Document actions` group MUST sit
in the header; product or lead scope and reading or review MUST be tabs under it. This applies instead of the
head surface split of "Document actions render on the page header line; the toolbar holds the context-control
bar". Slides and lead surfaces keep their toolbar.

#### Scenario: A head opens review for an open period

- **WHEN** a head opens the report of an open period
- **THEN** Publish sits in the document actions of the header
- **AND** no context toolbar is rendered

### Requirement: Period arrow controls start their accessible name with the visible label

Period navigation arrow controls MUST keep an accessible name that begins with
their visible label in every language, so voice control can address the visible
word.

#### Scenario: A Russian report toolbar shows period arrows

- **WHEN** the Russian report toolbar renders Previous and Next period controls
- **THEN** each control's accessible name starts with the visible word on that
  control

### Requirement: Segmented toolbar groups share one height

On a wide screen the slide format toggle (`Document` / `Presentation`) MUST use
the same segmented toolbar track height as the neighbouring scope and view-mode
groups instead of standing taller than them.

#### Scenario: A lead opens slides on a desktop

- **WHEN** the lead slides toolbar renders the format toggle beside the other
  segmented groups
- **THEN** the format track matches the neighbouring group height
- **AND** both format segments fill that track
