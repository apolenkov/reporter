## MODIFIED Requirements

### Requirement: Clamped slide rows provide persistent full-text disclosure

Every non-empty slide row MUST expose a persistent, focusable disclosure that
reveals the complete status-and-text content inline without depending on
rendered overflow measurement. Risk disclosure MUST also show supplied impact
and mitigation; Decision disclosure MUST show supplied impact. Missing
supporting values MUST be omitted rather than fabricated.
Risk and decision rows MUST NOT clamp their primary text: the complete risk or
decision text is visible at rest. Current work and next focus rows keep the
compact two-line default on desktop (four lines below the desktop breakpoint).
The control MUST expose its expanded state and controlled region to assistive
technology, support keyboard activation, collapse on Escape while retaining
focus, and MUST NOT invoke an edit or mutate report data. The existing pointer
hover description and editable-row activation remain.

#### Scenario: A keyboard user reads and closes a long row

- **GIVEN** a long Current or Next row whose body exceeds the clamped lines
- **WHEN** the user focuses and activates its full-text disclosure
- **THEN** the complete row text remains visibly expanded until explicitly collapsed
- **AND** Escape collapses it with focus still on the disclosure
- **AND** no edit or draft command is emitted

#### Scenario: risk and decision prose stays whole at rest

- **GIVEN** a long Risk or Decision row
- **WHEN** the slide renders
- **THEN** its complete text is visible without a line clamp
- **AND** its disclosure still reveals supporting details on activation

#### Scenario: Supporting prose is available

- **GIVEN** a Risk has impact and mitigation, or a Decision has impact
- **WHEN** the user expands its disclosure
- **THEN** each supplied value is shown with its field label
- **AND** blank values do not create placeholder details

### Requirement: Slide row metadata stays outside the prose flow

Every non-empty Current work, Next focus, Risks and Decisions row MUST render
its record prose from the same stable left edge. A compact right metadata rail
MUST keep the record-author badge at its top-right, a visible status glyph, and
the applicable stage marks at its bottom-right. Metadata MUST NOT enter the
prose flow or change the left alignment of wrapped text. Stage marks MAY wrap
within the rail when needed. A row MUST NOT render a visible status word.

Every row MUST show its persisted record-author badge, including consecutive
rows by the same author and owner rows in Mine scope. Missing author resolution
MUST retain the existing unknown-author mark and MUST NOT be replaced with the
last editor or another inferred identity.

The existing hover details MUST remain. The prose itself MUST be a focusable
disclosure: click, Enter and Space toggle persistent full-text details, while
Escape collapses and retains focus on the prose. These reading commands MUST
NOT invoke editing. An editable row MUST retain double-click editing and MUST
show an explicit keyboard-reachable Edit action inside its expanded content.
Expanded details MUST list the row's stages.

#### Scenario: Metadata does not indent row prose

- **GIVEN** rows in Current work, Next focus, Risks and Decisions carry author, status or stage marks
- **WHEN** the slide renders the rows
- **THEN** every prose body begins at the same left edge
- **AND** author, status and stage marks remain visible in the right metadata rail

#### Scenario: Repeated record author stays visible

- **GIVEN** consecutive rows belong to the same record author
- **WHEN** the cell renders those rows
- **THEN** every row shows that author's badge at top-right
- **AND** no neighboring row is required to identify the author

#### Scenario: status glyph is shape-distinct and wordless

- **GIVEN** rows in different statuses
- **WHEN** the cell renders those rows
- **THEN** each row shows its status glyph of a distinct shape
- **AND** no visible status word is rendered in the row

#### Scenario: Reading and editing remain separate

- **GIVEN** an editable row with clamped prose
- **WHEN** the user activates its prose with click, Enter or Space
- **THEN** the disclosure changes only its reading state
- **AND** no edit or report-data command is emitted
- **AND** the expanded content exposes a separate Edit action
