## ADDED Requirements

### Requirement: Placeholders of the overview, the history and Admin match the loaded page

The placeholder of the lead overview MUST have the title row and the period bar of the loaded page and the same
distance from the site header. The placeholder of the history MUST reserve the summary column. The placeholder
of an Admin table MUST have six columns. Each MUST be announced as a loading status.

#### Scenario: The history finishes loading on a wide screen

- **WHEN** the history replaces its placeholder at 1440 CSS pixels
- **THEN** the cards keep their width, because the summary column was reserved

### Requirement: The menu does not wait for a heavy table

The session, the Admin snapshot, the analytics and the weekly report MUST each be requested separately from
the other queries of the page.

#### Scenario: Analytics answers slowly

- **WHEN** the trends query takes several seconds
- **THEN** the menu and the name of the signed-in user appear without waiting for it

## MODIFIED Requirements

### Requirement: Report skeletons preserve the loaded surface hierarchy

The lead, head, and viewer report loading skeletons MUST preserve the loaded
surface's outer width, vertical spacing, header title/action split, compact week
arrows, status lines, view tabs, and primary content-card order. The weekly form
skeleton MUST reserve the loaded product list card with a bounded fifteen-row
overview and represent the unknown directions and section region with an empty
position-width continuation landmark; it MUST NOT fabricate data-dependent
direction, filter, or accordion rows. The lead form MUST pair its loading and
loaded body containers through the same position-width landmark. A skeleton MUST
NOT introduce a center label, oversized toolbar, or control grouping absent from
the loaded page.

#### Scenario: a lead report finishes loading

- **WHEN** the lead form changes from its skeleton to loaded content
- **THEN** the title/action landmarks and the period/view toolbar clusters keep the same alignment and approximate height
- **AND** the first primary content card begins in the same visual region

#### Scenario: a head or viewer report finishes loading

- **WHEN** the shared weekly report changes from its skeleton to loaded content
- **THEN** the header, view tabs, product list card rows, and dynamic body boundary retain the same order and width allocation
- **AND** the product list begins at the same horizontal and vertical landmark within the bounded placeholder-count contract
- **AND** the loading state does not invent direction, activity, filter, or accordion rows before their data is known

#### Scenario: a head or viewer slide route renders its outer fallback

- **WHEN** the shared weekly report skeleton renders in slides mode
- **THEN** its header keeps the compact week arrows and status line placeholders of the loaded header
- **AND** resolving the slide route does not remove an extra header landmark or change compact header wrapping

#### Scenario: viewer slide data resolves after the shell renders

- **WHEN** the viewer slide shell is visible while authority, export, and period data remain pending
- **THEN** the shell reserves the same compact header rows and period-navigation row as the loaded slide surface
- **AND** the context bar, slide deck, and slide article keep their vertical positions when the data resolves
