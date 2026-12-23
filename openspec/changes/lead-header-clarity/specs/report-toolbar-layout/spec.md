## ADDED Requirements

### Requirement: Report and Slides stay reachable from the wide overview toolbar

At wide desktop widths the Report/Slides view switch MUST stay open in the right panel of the lead
overview toolbar, matching the Slides view. On phones it MUST remain inside View options with the
assistant and record visibility controls. The View options trigger MUST use the shared pill-shaped
control form.

#### Scenario: A lead opens the overview on a wide screen

- **WHEN** the overview renders at a desktop width
- **THEN** the Report/Slides switch is visible beside the period controls
- **AND** View options still holds the assistant and record visibility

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

### Requirement: Segmented toolbar groups share one height

On a wide screen the slide format toggle (`Document` / `Presentation`) MUST use
the same segmented toolbar track height as the neighbouring scope and view-mode
groups instead of standing taller than them.

#### Scenario: A lead opens slides on a desktop

- **WHEN** the lead slides toolbar renders the format toggle beside the other
  segmented groups
- **THEN** the format track matches the neighbouring group height
- **AND** both format segments fill that track

### Requirement: Sticky week tabs contribute to the scroll offset

The sticky week tabs MUST contribute their height to `--sticky-toolbar-offset`, and `scroll-padding-top`
MUST apply at every width on pages that render a sticky toolbar so a focused control is not covered by
either sticky surface. Pages without a sticky toolbar MUST NOT reserve that scroll padding.

#### Scenario: A focused control sits below the sticky week tabs

- **WHEN** the lead tabs through the overview at 390 or 960 CSS pixels
- **THEN** the scroll offset includes the sticky week tabs height
- **AND** the focused control stays clear of the sticky tabs

#### Scenario: A page without a sticky toolbar

- **WHEN** a page renders no sticky report toolbar
- **THEN** no scroll padding is reserved for a sticky toolbar
