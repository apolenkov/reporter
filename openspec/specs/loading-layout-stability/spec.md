# loading-layout-stability Specification

## Purpose

Keep loading feedback visually faithful to the report surface it replaces so users retain stable landmarks and avoid unnecessary layout jumps while data resolves.

## Requirements

### Requirement: Report skeletons preserve the loaded surface hierarchy

The lead, head, and viewer report loading skeletons MUST preserve the loaded surface's outer width, vertical spacing, header title/action split, compact single context bar, audience-specific interstitial rows, and primary content-card order. The weekly form skeleton MUST reserve the bounded 15-card MVP overview and represent the unknown activity and section region with an empty position-width continuation landmark; it MUST NOT fabricate data-dependent activity, filter, or accordion rows. The lead form MUST pair its loading and loaded body containers through the same position-width landmark. A skeleton MUST NOT introduce a center label, oversized toolbar, or control grouping absent from the loaded page.

#### Scenario: a lead report finishes loading

- **WHEN** the lead form changes from its skeleton to loaded content
- **THEN** the title/action landmarks and the period/view toolbar clusters keep the same alignment and approximate height
- **AND** the first primary content card begins in the same visual region

#### Scenario: a head or viewer report finishes loading

- **WHEN** the shared weekly report changes from its skeleton to loaded content
- **THEN** the header, context bar, viewer acknowledgement row when applicable, portfolio overview, and dynamic body boundary retain the same order and width allocation
- **AND** the portfolio overview begins at the same horizontal and vertical landmark within the bounded placeholder-count contract
- **AND** the loading state does not invent activity, filter, or accordion rows before their data is known

#### Scenario: a head or viewer slide route renders its outer fallback

- **WHEN** the shared weekly report skeleton renders in slides mode
- **THEN** its header omits the form-only report status placeholder
- **AND** resolving the slide route does not remove an extra header landmark or change compact header wrapping

#### Scenario: viewer slide data resolves after the shell renders

- **WHEN** the viewer slide shell is visible while authority, export, and period data remain pending
- **THEN** the shell reserves the same compact header rows and period-navigation row as the loaded slide surface
- **AND** the context bar, slide deck, and slide article keep their vertical positions when the data resolves

### Requirement: Slide skeletons mirror the current full-width article

The lead and head slide loading skeleton MUST represent the current full-width
slide article with its hero, summary strip, four-column headings, and
product-card body. It MUST NOT render a sidebar-plus-canvas layout. At compact
widths, the placeholder MUST remain contained without horizontal page overflow.

#### Scenario: slide data resolves

- **WHEN** a slide deck replaces the loading skeleton with the current article
- **THEN** the main content stays full width and the hero/article landmarks remain in the same order
- **AND** no sidebar disappears during the transition because none was shown in the skeleton

#### Scenario: slide skeleton renders on a compact viewport

- **WHEN** the slide skeleton renders at a supported compact width
- **THEN** its article shell remains within the viewport and every placeholder column is reachable without document-level clipping

### Requirement: Sign-in column holds its geometry while the last role loads

In the development sign-in column of the landing page, the heading, primary action, status line, and role card MUST keep the same position and size (within 1 CSS pixel) between the server-rendered skeleton and the resolved last-role or role-picker card at 375 and 1440 CSS pixels. The status line MUST stay empty until the stored role is read, so its text is written once and does not shift as the resume text replaces the default text.

#### Scenario: A returning visitor opens the landing page

- **WHEN** the stored last role resolves after hydration
- **THEN** the role card keeps the skeleton's reserved height and the status line text appears without moving any other control
- **AND** the page records no layout-shift entry

### Requirement: History toolbar holds its geometry while the session loads

While the session is unresolved, the History toolbar MUST render the resolved
toolbar's frame, padding, border, search slot and archive-toggle footprint. That
reserve MUST be invisible, inert and absent from the accessibility tree, and MUST
NOT render a role-scoped search. The toolbar and the History panel MUST keep the
same position and size (within 1 CSS pixel) between the loading and resolved
states at 375 and 1440 CSS pixels. A resolved archive count that changes the
toolbar's wrap state at an intermediate width is outside this guarantee.

#### Scenario: History resolves the session after first paint

- **WHEN** History mounts while the session is loading and the session then resolves to Lead, Head, Admin or Viewer at 375 or 1440 CSS pixels
- **THEN** the toolbar and the History panel keep their position and size within 1 CSS pixel
- **AND** no search box or archive toggle is focusable, clickable or announced before the role resolves
- **AND** the page records no layout-shift entry attributed to the toolbar or the History panel

### Requirement: Overview and trends placeholders reserve the loaded geometry

The lead overview placeholder MUST reserve the loaded records section and its
`overview-record` rows: its placeholder rows MUST use the same row height and
section landmarks as the loaded overview instead of generic short cards. The
trends placeholder MUST reserve the changes block position above the tables,
with the same card frame and a body placeholder, so the tables do not move down
when history arrives on a phone.

#### Scenario: The lead overview finishes loading on a wide screen

- **WHEN** the lead status overview replaces its placeholder on a computer
- **THEN** the records section and `overview-record` row positions keep their
  place within the loading skeleton contract
- **AND** the placeholder does not grow into short generic cards

#### Scenario: Trends loads on a phone

- **WHEN** the trends history query resolves after the page renders
- **THEN** the changes block occupies the placeholder slot that was already
  reserved
- **AND** the table sections below it do not jump down

### Requirement: Overview week tabs and data-week are always in the markup

The overview week grid MUST render its week tabs and `data-week` attribute on
the first server render and after hydration on every width. Whether the week
tabs and only the active week's lanes are visible MUST be decided by the
container query CSS, not by a post-hydration width observer.

#### Scenario: The overview opens on a phone

- **WHEN** a lead opens the overview on a narrow screen
- **THEN** the server and hydrated markup contain the same week tabs and
  `data-week`
- **AND** the container query hides inactive lanes without a reflow after
  hydration
- **AND** switching tabs updates `data-week` without resizing

### Requirement: Trends section skeletons mirror the loaded table grid

While a Trends section query is pending, its loading placeholder SHALL render a table with the same sticky first column and data-column geometry as the loaded analytics tables instead of a fixed-height block. It SHALL remain an announced loading status with the reduced-motion-safe animation.

#### Scenario: A Trends section loads on a phone

- **WHEN** a Trends section replaces its placeholder at 390 CSS pixels
- **THEN** the placeholder has a sticky name column and data columns sized by the shared analytics table variables
- **AND** the section remains an announced busy status

#### Scenario: A Trends section loads on a wide screen

- **WHEN** the placeholder is replaced by a loaded table at a desktop width
- **THEN** both use the same table grid and column classes
