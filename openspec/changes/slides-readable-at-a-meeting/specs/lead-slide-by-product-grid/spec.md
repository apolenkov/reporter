## MODIFIED Requirements

### Requirement: Item rows attribute author, priority, status, and stage

An item row MUST show the record author's initials badge in a dedicated
top-right metadata rail, wrapping item text at the stable left edge, and SDLC
stage watermark icons at the bottom-right where applicable. Every row MUST show
its author mark, including consecutive rows by the same author and owner rows in
Mine scope. An unresolved author MUST render the existing unknown-author mark;
the UI MUST NOT substitute a last editor or another inferred identity.

Status MUST be communicated by a visible status glyph of a shape distinct per
workflow state: in progress, planned, done, paused, at risk, blocked and
postponed. The at-risk, blocked and done shapes MUST match the product header's
status glyphs. A paused row MUST NOT share its glyph with an in-progress row,
and a planned row MUST have its own tone, glyph and label distinct from both
in-progress and postponed rows. Status words MUST NOT be rendered visibly in
the row; the row's accessible text, hover description and the footer legend
MUST name the status with the same word, and the planned label MUST match the
row's accessible name. Author colors come from a deterministic
cycle of existing tokens assigned per slide with the lead always first. The
badge's tooltip MUST use the canonical short name as defined by
`user-name-display`.

The item status tone map MUST be exhaustive over the validated
`ItemWorkflowStatus` contract (`planned | in_progress | paused | postponed |
done`) and MUST reuse the canonical status mapping for own and foreign rows.
An unvalidated or unknown item status MUST be rejected before rendering;
planned is a first-class canonical tone, not a compatibility fallback for
unknown values. Current work, next focus,
and risks use their canonical tone/glyph mappings, while risk severity remains
in the row frame. A risk with `riskSeverity: "blocked"` MUST render with the
row highlight treatment and its blocked status glyph; blocker emphasis MUST NOT
appear outside the Risks column.

Current work and next focus rows MAY clamp their body to two lines on desktop
to keep the grid compact, but their prose MUST act as a focusable disclosure
that expands the full text and supplied supporting details inline. Risk and
decision rows MUST NOT clamp their text: the complete risk or decision text
MUST be visible at rest. Click, Enter and Space MUST toggle the reading state;
Escape MUST collapse it and retain focus on the prose. Editable rows MUST keep
double-click editing and MUST expose an explicit Edit action after expansion.
Reading activation MUST NOT emit an edit command. Clamping MUST NOT remove a
source row; all rows remain present in Document density and all rows/pages
remain present exactly once in Presentation density.

#### Scenario: consecutive same-author rows retain record attribution

- **WHEN** one cell holds three consecutive items by the same contributor
- **THEN** all three rows show that contributor's initials badge at top-right
- **AND** every row's text starts at the same left edge

#### Scenario: every record row shows its status glyph

- **WHEN** a slide renders in-progress, planned, done, paused, at-risk, blocked
  and postponed rows
- **THEN** every row shows a visible status glyph whose shape is distinct for
  each status
- **AND** no status word is rendered visibly in the row
- **AND** assistive technology reads the status text and the footer legend names
  each status present on the slide

#### Scenario: paused differs from in-progress

- **WHEN** a current item on pause renders beside an in-progress item
- **THEN** their status glyphs and row frames are distinguishable without color alone

#### Scenario: planned row is not shown as in progress

- **WHEN** a next-week item has workflow status `planned`
- **THEN** its row shows the planned glyph and a tone distinct from in-progress
  and postponed rows
- **AND** its accessible label, hover description and the footer legend name it
  Planned
- **AND** the next-week column does not contain the words "In progress"

#### Scenario: risk and decision text is never clipped

- **WHEN** a long risk or decision renders in its column
- **THEN** the complete text is visible without a line clamp
- **AND** the row still exposes its full-text disclosure with supporting details

#### Scenario: clamped text remains available

- **WHEN** a current or next item text exceeds two lines in a slide row
- **THEN** the visible body is clamped to two lines on desktop
- **AND** click, Enter or Space on its prose persistently expands the complete text and status
- **AND** Escape collapses the disclosure with focus retained on the prose
- **AND** the source item is not dropped from the document or presentation pages

#### Scenario: blocked risk highlights

- **WHEN** a risk has severity `blocked`
- **THEN** its row gets the highlight treatment, shows its blocked status glyph,
  and keeps stage icons in the bottom-right metadata rail

#### Scenario: A reader inspects a record with a stage

- **WHEN** a record with a stage appears in a meeting slide
- **THEN** the stage is named for assistive technology and in the expanded details
