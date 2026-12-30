## MODIFIED Requirements

### Requirement: Overview cards MUST expose their actions flat, one click and one menu level

Read-only Report Overview MUST keep three weeks. Editable week cards MUST show `This week` and `Next week`. Each Current or Next item MUST show its status icon, text and stage badges below the text. An editable status MUST have exactly one button. Its icon shows the current value and opens the menu without writing. Its last entry MUST open the outcome flow when eligible, never for Previous, unconfirmed carry or derived Next. No separate Update status, nested or overflow menu is allowed. Previously planned verdicts keep their own menu under `lead-plan-verdict` and write only the selected week's occurrence. Prior-week records remain read-only.

The action row MUST contain Edit (pencil), week move, comment, Plan or Restore where applicable and a stage control only for Products with multiple owned stages. It MUST stay visible on touch devices. The status icon MUST always be visible. On pointer devices the other actions appear on hover, focus within or while a control is open, floating over the corner without resizing text or cards and stepping aside for inline editing. Hidden controls MUST remain accessible and in Tab order. Keyboard actions MUST return focus to their trigger. Columns MUST fit without horizontal page overflow.

Stage choices MUST be limited to owned stages. Draft writes MUST preserve every other field and MUST NOT remove a Product's last stage. Updating an unconfirmed carry through the status menu MUST clear its marker without a separate Confirm.

#### Scenario: an ordinary active item is shown

- **WHEN** Overview renders an editable Current or Next item with no restore or historical-replan state
- **THEN** it shows the status icon, its text and its stage badges
- **AND** no text button and no metadata line is visible until hover or focus

#### Scenario: actions appear on hover without moving the layout

- **WHEN** the lead hovers the item or moves keyboard focus into it outside the week page on a hover device
- **THEN** Edit, the week move and the stage control become visible in one row
- **AND** the card and its neighbours keep their size and position
- **AND** no "More actions" control is rendered

#### Scenario: the week page row rests visible

- **WHEN** the lead week page renders an editable record with a pointer device
- **THEN** the status icon is always visible and its detail pencil appears on hover or focus without moving it
- **AND** the row's hover band stays inside its column

#### Scenario: Done is one click on the icon

- **GIVEN** a lead used to mark a record Done by clicking the icon
- **WHEN** the lead activates that icon
- **THEN** the status remains unchanged until the lead chooses Done from the menu

#### Scenario: Opening a status never completes a record

- **WHEN** the lead activates a status with a pointer, touch or keyboard
- **THEN** one menu opens anchored to the icon and no field changes
- **AND** Escape restores focus to that icon
- **AND** choosing Done uses the existing completion, reason and undo flow

#### Scenario: the status menu holds the outcome

- **GIVEN** an editable Current item that can be resolved
- **WHEN** the lead opens its status menu
- **THEN** the progress statuses and one outcome entry are listed in that single menu
- **AND** choosing the outcome entry opens the existing outcome flow

#### Scenario: the stage label is set on the card

- **GIVEN** an editable Product item
- **WHEN** the lead opens its stage control and checks a stage owned by the unit
- **THEN** the item's stages update through the canonical draft save path
- **AND** the control lists only the unit's owned stages, one level deep

#### Scenario: the last stage cannot be removed

- **GIVEN** an editable Product item with one stage
- **WHEN** the lead opens its stage control
- **THEN** that stage cannot be unchecked and the control says a Product update needs a stage
- **AND** no draft patch is emitted

#### Scenario: an Activity item has no stage control

- **WHEN** Overview renders an editable Activity item
- **THEN** its action row has no stage control

#### Scenario: keyboard operation preserves context

- **WHEN** the lead operates the status menu or a row control with a keyboard, or closes a dialog
- **THEN** focus returns to the triggering item control or the Overview heading
- **AND** the week columns remain visible without document-level horizontal overflow

#### Scenario: returning from the editor keeps the entry field clear

- **WHEN** the lead saves an edit or closes the editor
- **THEN** focus returns to the detail pencil without opening its hint over the entry field
- **AND** moving back to the pencil with Tab or hovering it still shows the hint inside the main landmark

#### Scenario: an unconfirmed carried item is shown

- **WHEN** Overview renders a carried Current item that the lead has not updated in the selected week
- **THEN** its status icon visibly marks it as continued or planned but not updated this week
- **AND** the status menu lets the lead update it without a separate Confirm action

#### Scenario: prior week remains read-only

- **WHEN** Overview renders Previously planned content
- **THEN** no control edits, moves or changes the status of the prior-week occurrence
- **AND** verdict controls, when shown, change only the selected week's occurrence

#### Scenario: touch shows the row without hover

- **WHEN** the Overview renders editable items on a device without hover
- **THEN** each item's action row is visible and every control has a touch-size target
