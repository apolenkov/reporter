# report-toolbar-responsive Specification

## Purpose

Keep report and slide toolbars usable at every supported width: semantic clusters hold together from phone to wide desktop, controls stay reachable and readable, period controls stack consistently on narrow toolbars, unavailable arrows read unavailable, and sticky surfaces publish the scroll offset that keeps focused controls visible.

## Requirements

### Requirement: All toolbar controls stay reachable at narrow viewport widths

The header action group and the context-control bar MUST each keep every control
reachable at narrow widths; controls MUST NOT be clipped out of reach.
The report title and department context MUST wrap at narrow widths rather
than lose meaningful names to truncation.

1. When the header action group's controls exceed the available width, the header
   line MUST wrap so no document action becomes unreachable.
2. When the context bar's controls exceed the available width, the bar MUST allow
   horizontal scrolling or wrapping so no context control becomes unreachable; it
   MUST NOT clip controls with no way to reach them.

#### Scenario: the context bar overflows on a narrow screen

- **WHEN** the context-control bar has more controls than fit the viewport width
- **THEN** every control remains reachable via horizontal scroll or wrapping,
  none is clipped out of reach

#### Scenario: the header action group overflows on a narrow screen

- **WHEN** the header line's action group has more controls than fit beside the
  title block
- **THEN** the header line wraps so every document action remains reachable

#### Scenario: A mobile report has a long department name

- **WHEN** a report header renders at 375 CSS pixels with a long department context
- **THEN** the complete title and context remain readable without clipping the document actions

### Requirement: Report context controls preserve semantic clusters at every supported width

The lead, head, and viewer report context bars MUST keep controls that answer the same question in one visible cluster. Period navigation and its show-archived-periods filter MUST remain adjacent on desktop; view scope, mode, review, and trailing utility controls MUST remain a distinct trailing cluster. Responsive reflow MUST keep every control reachable without inserting unexplained empty space inside either cluster.

#### Scenario: archived periods exist on a wide lead report

- **WHEN** a lead opens a report with archived periods at a desktop width
- **THEN** the archive filter renders directly after the period navigator and its separator
- **AND** flexible space separates that complete period cluster from the trailing view controls

#### Scenario: context controls reflow at a compact width

- **WHEN** the same report context controls do not fit on one row
- **THEN** the clusters wrap without clipping any control or separating the archive filter from period navigation

### Requirement: Lead preview navigation remains readable on mobile

The legacy `/reporter/report/[reportId]/preview` address MUST redirect to the same report with `?step=preview`. The overview MUST handle preview without a separate screen or header.

#### Scenario: A lead returns from Review on a phone

- **WHEN** a lead opens the preview address for an editable report at 375 CSS pixels wide
- **THEN** the overview opens `Review` with a reachable `This and next` tab that fits without overlap
- **AND** activating it returns to `This and next` with the draft intact

#### Scenario: A lead follows a preview link after submission

- **WHEN** a lead opens the preview address for a submitted section
- **THEN** the same report opens in its read-only overview without editable steps or a return-to-edit action

### Requirement: Sticky toolbar scroll offset reflects breakpoint stickiness

The sticky context toolbar MUST publish the `--sticky-toolbar-offset` CSS variable on the root document element only when the viewport matches the sticky breakpoint (`width >= 48rem`). When the viewport drops below `48rem`, the variable MUST be removed so static mobile layouts do not retain an offset.

#### Scenario: Sticky toolbar at narrow mobile width

- **WHEN** a report toolbar with `sticky=true` renders on a viewport narrower than `48rem` (e.g. 375px)
- **THEN** `--sticky-toolbar-offset` is not set on the document element (or is cleared)
- **AND** resizing to desktop (`>= 48rem`) measures and sets `--sticky-toolbar-offset`

### Requirement: Phone report headers put the primary document action first and full width

At 360 and 390 CSS pixel widths, the report header action group MUST render the
primary document action first in the markup and DOM order on a full-width row,
with secondary document actions below it in centred rows or in a menu. Action
order MUST NOT be changed with CSS `order`. Secondary button labels MUST be
centred, count badges MUST keep only the count with its caption on one line while
the lifecycle phrase may wrap, and visual separators MUST NOT end a wrapped line.

#### Scenario: Head opens an editable report on a phone

- **WHEN** the report header renders at 360 or 390 CSS pixels
- **THEN** the primary action is the first row and spans the full width
- **AND** every secondary document action sits below it with its label centred
- **AND** the primary action precedes secondary slots in the DOM
- **AND** no action slot relies on CSS `order`

#### Scenario: A count or separator wraps at a narrow width

- **WHEN** the header counter or queue metadata has to wrap at a narrow width
- **THEN** only the counter number and its caption stay on one line
- **AND** the surrounding label phrase may wrap
- **AND** the visual separator never appears at the end of a line

### Requirement: Report and Slides stay reachable from the wide overview toolbar

At wide desktop widths the Report/Slides view switch MUST stay open in the right panel of the lead
overview toolbar, matching the Slides view. On phones it MUST remain inside View options with the
assistant and record visibility controls. The View options trigger MUST use the shared pill-shaped
control form.

#### Scenario: A lead opens the overview on a wide screen

- **WHEN** the overview renders at a desktop width
- **THEN** the Report/Slides switch is visible beside the period controls
- **AND** View options still holds the assistant and record visibility

#### Scenario: A lead changes view without losing the week

- **WHEN** the lead switches between Report and Slides
- **THEN** one switch retains the selected week and step, and the week header stays aligned
- **AND** the weekly slide shows current and next work side by side on a wide screen
- **AND** only a deck with multiple slides offers a strip and an expand/collapse action
- **AND** a blocked draft links to Review while a ready one opens the submission confirmation

#### Scenario: A lead opens the overview on a phone

- **WHEN** the overview renders at a phone width
- **THEN** Report/Slides is available inside View options

### Requirement: Unavailable period arrows look unavailable at every width and view

An unavailable period navigation arrow that keeps a click explanation through `aria-disabled` MUST be
dimmed like a disabled button. Activating it MUST keep showing the explanation; the same MUST hold in
Slides. At phone width the period selector MUST use a short date label that fits without clipping at
320 CSS pixels. Each period list option MUST keep the full date as its accessible name while the short
date is shown visually.

#### Scenario: The next week is unavailable

- **WHEN** the lead is on the latest week and activates the unavailable next arrow in Report or Slides
- **THEN** the arrow is dimmed like a disabled control
- **AND** the explanation is shown and no navigation happens

#### Scenario: The period selector renders at 320 pixels

- **WHEN** the period selector renders on a 320-pixel-wide screen
- **THEN** the selected period uses the short date label without the year
- **AND** the label is not clipped

#### Scenario: A screen reader reads a period option on a phone

- **WHEN** the period list is open at phone width
- **THEN** each option's accessible name is the full date label
- **AND** the short visual date is hidden from assistive technology

### Requirement: Period controls stack consistently on narrow report toolbars

Below the desktop breakpoint every report toolbar MUST place the week selector
on its own full-width row, with the previous and next arrows and the archive
switch on the row below. The lead report, lead slides, head report and viewer
report MUST use the same arrangement, and the skeleton MUST reserve the same
rows. The selected week label MUST remain readable instead of collapsing to an
arrow or an ellipsis on a narrow phone.

#### Scenario: A lead or head opens a report toolbar on a phone

- **WHEN** a report toolbar renders below the desktop breakpoint
- **THEN** the week selector spans the full toolbar width on the first row
- **AND** the previous arrow, next arrow and archive switch share the second row
- **AND** the same arrangement appears in lead report, lead slides, head report
  and viewer report

### Requirement: Sticky report controls contribute to the scroll offset

Pages with a sticky report toolbar MUST apply `scroll-padding-top` using
`--sticky-toolbar-offset` so that keyboard focus stays visible. The lead
week page MUST account for its sticky header from 48rem up and MUST NOT
reserve space for an additional week selector.

#### Scenario: A focused control sits below the sticky header

- **WHEN** the lead tabs through the overview at 960 CSS pixels
- **THEN** the scroll offset accounts for the sticky week header
- **AND** the focused control stays clear of the header

#### Scenario: A page without a sticky toolbar

- **WHEN** a page renders no sticky report toolbar
- **THEN** no scroll padding is reserved for a sticky toolbar
