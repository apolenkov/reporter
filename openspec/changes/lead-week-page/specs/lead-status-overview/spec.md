## MODIFIED Requirements

### Requirement: Keep reporting controls compact

The editable overview MUST present its workflow through the three tabs in `Report steps` (`Last week`, `This and next`, `Review`). Secondary controls (fill from a past report, week picker and archived weeks, record visibility, the report assistant) MUST live in one disclosure named `More report actions`. Week and stage labels MUST use This week and Stage. The detailed entry form MUST use Save. The bottom record summary MUST link to individual records in their units while creation stays with the parent. Risk and decision capture MUST use application-styled 44 px choices and a primary save action.

#### Scenario: A Lead looks for a risk or a different report view

- **WHEN** a record is listed in the summary
- **THEN** its link reveals the record at its reporting unit
- **AND** secondary controls are accessible through `More report actions`

#### Scenario: A Lead switches between guided steps without leaving the report

- **WHEN** an editable Lead selects a tab in `Report steps`
- **THEN** the page updates the active step inline while retaining save status, Undo, and the completion action

### Requirement: Overview MUST be compact and contained

At desktop widths of at least 80 rem, all reporting units MUST form a flat
matrix with shared temporal boundaries, thin row separators, and no nested item
card chrome or document-level horizontal overflow. The identity column and the
three temporal columns MUST use four equal flexible tracks. Every cell in a
unit row MUST share that row's computed height. Within an item, description and
tag MUST own the flexible region while continuity and Edit occupy one stable
trailing rail; text growth MUST wrap without moving actions into a separate
column or causing document overflow. A collapsed unit MUST hide its body; an expanded unit MUST show every row
of its timeline inline. At smaller widths the same columns MUST
remain reachable in a contained sequential layout. Disclosure controls MUST
expose `aria-expanded` and `aria-controls`, and collapsed content MUST not
remain keyboard-focusable.

On the lead week page a unit card MUST instead show two columns, `This week` and `Next week`, side by side from a container width of 44rem and stacked below it; a read-only card adds `Last week` above them; the matrix rules above apply to head-like projections.

#### Scenario: Overview renders at desktop width

- **WHEN** Overview renders at 1280 by 900 or 1728 by 962
- **THEN** the three time columns align across reporting units
- **AND** document `scrollWidth` does not exceed `clientWidth`

#### Scenario: Desktop rows contain different amounts of text

- **WHEN** Overview renders at 1280x900 or 1728x962
- **THEN** all four column boundaries align across every reporting unit
- **AND** each cell within a row has equal height
- **AND** the document has no horizontal overflow

#### Scenario: An editable unplanned item wraps

- **WHEN** an unplanned Current item has a multi-line description
- **THEN** the `Unplanned` marker stays with the item's metadata row beneath the description
- **AND** the description, marker, and actions remain readable without overlap

### Requirement: Make editing visible before interaction

An editable unit MUST be a distinct card on a plain canvas with its name and actions in the card header. An editable record MUST show a dotted underline on hover and keyboard focus and MUST offer the detail pencil on hover and focus, and at rest on touch devices; on the lead week page the pencil rests visible in a quiet colour at every pointer type and brightens on hover or focus. An empty entry MUST show a bordered input. Unanswered prior plans MUST show the five individual verdicts beside the question. Unit creation MUST remain discoverable while editing is temporarily unavailable and MUST respect read-only permissions.

#### Scenario: A Lead scans a week on a phone

- **WHEN** the Lead opens an editable week
- **THEN** they can locate the input and the detail action without hovering
- **AND** each pending plan offers Done, In progress, Next week, Paused and Won't do
