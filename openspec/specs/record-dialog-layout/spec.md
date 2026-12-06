# record-dialog-layout Specification

## Purpose

Give item, risk, and decision editors one consistent two-column record-dialog layout.

## Requirements

### Requirement: The three record dialogs share one two-column layout

The Item, Risk, and Decision dialogs MUST render with the same two-column layout
so the lead reads them as one family: primary text fields on the left, and a
right-hand CLASSIFICATION panel holding the PARENT picker, the SDLC Stages
selector, and the Status/Severity control.

1. The PARENT picker MUST live in the right-hand CLASSIFICATION panel in all three
   dialogs and MUST always render. It offers the section author's products AND
   attached activities as parents, so the lead can scope a record to a product or
   to an activity.
2. The SDLC Stages selector and the Status (item) / Severity (risk) control MUST
   sit in the same CLASSIFICATION panel, in the same order across dialogs. The
   SDLC Stages selector MUST be hidden when the chosen parent is an ACTIVITY (an
   activity has no stage), and MUST render when the chosen parent is a product.
3. The primary text fields (item description; risk text/impact/mitigation; decision
   text/impact; plus decision deadline and item priority rank) MUST occupy the
   left column. The Decision dialog carries NO Owner field — a decision is always
   owned by its author (the current lead on create, the saved owner on edit), so
   `owner` is persisted automatically and never shown as an editable input.
4. Where a consequence-preview banner already exists (the risk severity preview), it
   MUST remain above the stage selector.

#### Scenario: the parent picker is consistently placed

- **WHEN** a lead opens any of the Item, Risk, or Decision dialogs
- **THEN** the parent picker appears in the right-hand CLASSIFICATION panel
- **AND** it renders even if there is only one parent available

#### Scenario: classification controls group identically

- **WHEN** a lead opens any of the three dialogs on a PRODUCT parent
- **THEN** the SDLC Stages selector and the Status/Severity control are grouped
  together in the CLASSIFICATION panel in the same order

#### Scenario: an activity parent hides the stage selector

- **WHEN** a lead selects an activity as the parent in any of the three dialogs
- **THEN** the SDLC Stages selector is not rendered
- **AND** the Status/Severity control still renders in the CLASSIFICATION panel

#### Scenario: the Decision dialog shows no Owner field

- **WHEN** a lead opens the Decision dialog to create or edit a decision
- **THEN** no Owner input is rendered, and the left column holds the decision
  text, the deadline, and the impact
- **AND** the saved decision still carries an `owner` derived from the author (the
  current lead on create, the unchanged saved owner on edit), keeping the
  mine/foreign and `LockBadge` logic intact

### Requirement: Risk and decision prose MUST expose and enforce the shared text boundary

Every risk text, impact, and mitigation field and every decision text and impact field MUST expose an associated 500-character limit derived from the shared report-text schema. Empty or invisible-only prose and prose over the limit MUST block save with a concise field error. Over-limit input MUST remain in the field for correction and MUST NOT be silently truncated.

#### Scenario: A lead pastes prose over the limit

- **WHEN** a lead pastes 501 characters into a risk or decision prose field and saves
- **THEN** the complete draft remains visible and the invalid field receives focus
- **AND** a concise associated error identifies the 500-character limit
- **AND** no save callback runs

#### Scenario: A lead enters boundary-valid prose

- **WHEN** every required prose field contains visible text of at most 500 characters and the remaining form is valid
- **THEN** the dialog permits save with the expected trimmed payload

### Requirement: Priority rank selection MUST accept only whole ranks

The item priority rank select MUST report either `null` or a whole integer rank.
Any value that is not a strictly valid integer representation MUST be normalized
to `null` before it reaches the draft; a partial parse or `NaN` MUST NOT be
propagated.

#### Scenario: Priority selection hardening

- **WHEN** the priority rank select reports a value that is not a strictly valid
  integer representation (for example `"2foo"` or `"invalid"`)
- **THEN** the rank is normalized to `null` and the draft receives no partial
  number and no `NaN`

### Requirement: Record text feedback uses the existing schema metric

The shared record textarea count and overflow state SHALL measure Unicode code points consistently with the governing shared text schema. Numeric limits and associated error/hint references SHALL remain unchanged. Over-limit drafts SHALL remain available without truncation or a new native `maxlength`.

#### Scenario: A schema-valid non-BMP field

- **WHEN** the current 500-point field contains 500 non-BMP code points and no other error
- **THEN** its count is 500 and the field is not marked invalid for length

#### Scenario: A non-BMP field overflows

- **WHEN** the field contains 501 non-BMP code points
- **THEN** its count is 501, feedback identifies one point over the limit and the complete value remains

#### Scenario: Combining marks remain separate points

- **WHEN** the field contains 250 visible letters each followed by one combining mark
- **THEN** the count remains 500, matching the existing schema rather than a new grapheme policy
