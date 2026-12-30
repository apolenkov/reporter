## ADDED Requirements

### Requirement: Priority is one checkbox without a number

Every item editor MUST offer one `Priority` («Приоритет») checkbox and no rank selection. Checking
it on an unranked item MUST store the next free place after the section's other ranks; an item that
already has a rank MUST keep it; clearing it MUST store `null`. No surface (lead form, slides, head
report, printed report) MUST show the number.

#### Scenario: The lead marks a priority

- **WHEN** the section holds ranks 1 and 3 and the lead checks `Priority` on an unranked item
- **THEN** the item is stored with rank 4 and reads `Priority`

#### Scenario: The lead clears the mark

- **WHEN** the lead unchecks `Priority` and saves
- **THEN** the stored rank is `null`

## MODIFIED Requirements

### Requirement: The three record dialogs share one two-column layout

The lead's item, risk and decision editors MUST share one grid. Each editor MUST
use the popover surface and a 16px inset, 16px between field groups and 8px
between each label and its control. Primary text comes first. Paired fields
MUST align at the top in two equal columns on wide screens. On phones the
fields MUST stack in keyboard order and the save actions MUST remain reachable.
A long name MUST wrap without covering actions. Controls for an absent field
MUST NOT reserve an empty column.

#### Scenario: The lead edits an item in its week

- **WHEN** a lead adds or edits a record in either column
- **THEN** the column sets the week and the editor has no second week selector
- **AND** the description and product stages align, with status on a full row below
- **AND** each stage picker in all three editors names the selected stages beside its label
- **AND** the product or direction picker and the priority checkbox share the last row on wide screens
- **AND** saving or cancelling leaves the record in its original week

#### Scenario: The lead wants to move an existing record

- **WHEN** a lead uses the move action on a saved record
- **THEN** the arrow points to the destination week and its accessible name identifies the destination
- **AND** an unavailable move explains why without moving the record or losing unsaved text

#### Scenario: A risk or decision belongs to the card that opened it

- **WHEN** a lead creates or edits a risk or decision
- **THEN** its card name remains visible and its text spans both columns
- **AND** available product stages sit beside severity for a risk or the optional deadline for a decision
- **AND** the impact and mitigation of a risk share a row on a wide screen
- **AND** a single assigned stage already selected can appear once in the heading
- **AND** an activity has no stage picker and the remaining field has room to use the full width

#### Scenario: the parent picker is consistently placed

- **WHEN** a record editor offers a parent picker
- **THEN** the picker follows the description and classification controls
- **AND** the risk and decision editors keep their calling card as the parent

#### Scenario: classification controls group identically

- **WHEN** the lead edits a product record, risk or decision
- **THEN** the stage controls use the same spacing and align with their neighbouring fields

#### Scenario: an activity parent hides the stage selector

- **WHEN** the parent is an activity
- **THEN** the editor has no stage selector or empty column reserved for it

#### Scenario: the Decision dialog shows no Owner field

- **WHEN** a lead creates or edits a decision
- **THEN** no owner input appears
- **AND** the author is the current lead on creation and the original author on edit
- **AND** ownership and lock checks remain in force

#### Scenario: The selected product has no available stages

- **WHEN** the lead chooses a product with no assigned stages for a current item
- **THEN** the editor groups the explanation with the stage field and keeps the status controls below it
- **AND** saving is unavailable while the lead can still choose a different product

#### Scenario: The lead pauses a record

- **WHEN** the lead selects a status
- **THEN** the selected status uses the same border and fill as a selected stage, including a pause
- **AND** the required pause reason is separated from the status choices by one field gap
- **AND** on a wide screen the five choices share one line and the reason and next step have the same top and height
- **AND** the optional next step has a label and only one pause explanation, without a repeated question or placeholder

#### Scenario: Large text in a narrow editor

- **WHEN** the lead increases text size on a narrow phone
- **THEN** the product name and automatic stage hint wrap inside the dialog without overlapping controls

## REMOVED Requirements

### Requirement: Priority rank selection MUST accept only whole ranks

**Reason**: The rank is no longer selected; a record is a priority or it is not.

**Migration**: The stored `priorityRank` is unchanged; the form assigns it.
