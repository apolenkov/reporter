## MODIFIED Requirements

### Requirement: Paused and postponed rows keep the frame language

The lead slide grid MUST render `paused`, `planned` and `postponed` items inside the row language governed by `lead-slide-by-product-grid`: paused and postponed keep a dashed-family in-flight frame, a paused row uses a distinct frame from an in-progress row, `planned` has its own tone, glyph and label distinct from in-progress and postponed, and `postponed` uses muted text. Each row MUST additionally render its visible shape-distinct status glyph (paused glyph differs from the in-progress glyph; planned has its own glyph). The row MUST retain the sr-only status label and expose the specific status in its accessible and hover descriptions and expanded details, so identifying the status does not depend on color alone. The visible status label, hidden text, legend and row tooltip MUST use one word per status.

#### Scenario: paused item on the slide

- **WHEN** a current item with status `paused` renders on the lead slide
- **THEN** the collapsed row shows the paused status glyph and a frame distinct
  from an in-progress row
- **AND** no visible status word is added
- **AND** its sr-only label and accessible/hover descriptions identify "Paused"

#### Scenario: postponed item is distinct from planned

- **WHEN** a next item with status `postponed` renders beside a `planned` one
- **THEN** the postponed row keeps its muted treatment and its own status glyph
- **AND** the planned row keeps its own tone, glyph and "Planned" label
- **AND** accessible/hover descriptions and expanded details identify the distinct statuses
- **AND** the next-week column does not call the planned row "In progress"
