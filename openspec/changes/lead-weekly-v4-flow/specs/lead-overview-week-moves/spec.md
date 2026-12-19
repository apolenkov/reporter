## MODIFIED Requirements

### Requirement: Overview week moves MUST be reachable from hover icons and keyboard shortcuts

Each editable Current or Next item in the Report Overview MUST expose the item action row defined by the `lead-status-overview-actions` requirement "Overview cards MUST expose their actions flat, one click and one menu level" — that requirement is the single definition of the cluster, so its controls are not restated here — revealed on pointer hover and on keyboard focus within the item and always visible on touch; no other overflow menu is allowed. Within that row the week-move surface for this capability is the applicable week-move icon (toward Next for Current, toward Current for Next), and the row's Details control MUST offer the move commands. On pointer devices, an item that is not being edited MUST additionally be draggable onto a week drop zone. A week drop zone is an editable `This week` or `Next week` column of a reporting unit — its list and entry area together with its dated header — in the Overview's temporal columns and in the guided `Write & plan` week columns alike. A drop on the zone of the record's own reporting unit moves the record to that week, and dropping in the same unit and week is a no-op; a week header shared by several units is a drop zone for the week only and keeps the record's own unit. If the contract verification in tasks §1 confirms that the canonical write path and the lead's permissions accept a unit reassignment, a drop onto an editable column of a different reporting unit assigned to the lead MUST reassign the record through the same canonical draft and autosave path used by the week-move icon; until that verdict holds, week drop zones of other reporting units MUST NOT render. A cross-unit drop MUST produce a state that is valid in the target unit: when the target unit owns every stage the record carries (an Activity item carries none), the reassignment writes directly; when it does not, the drop MUST NOT write an invalid placement — it is refused without writing, the refusal explains that the record's stages do not exist in the target unit, and it points the lead to the `···` Details editor, where the unit control re-lists the stages owned by the selected unit and the unit change and stage choice save together in one canonical write. The tasks §1 verification covers this stage-validity branch together with the write path and the lead's permissions. No Overview-specific mutation exists. The week-move icon, keyboard shortcut, and drag drop MUST follow the placement-or-acknowledgement contract in `record-status-derivation` through the canonical draft and autosave path: a record without a stored next step changes placement, while a record that carries a stored `nextStepText` gets that plan acknowledged in place — it keeps its Current placement, text, stored progress, and `stableId`, and only `carriedOver` clears — so no icon, shortcut, or drop silently relocates it or synthesizes a Next occurrence. A move that would create a second active occurrence for the same `stableId` in the target week, or that would collide with a linked continuation of the same lineage already placed in that week, MUST be rejected without writing and MUST explain that both records stay where they are. Week-move targets are exactly Current and Next: no icon, shortcut, or drag destination may place a record beyond the next week or into the previous period. With keyboard focus on the card, `Alt+ArrowRight` MUST move a Current item to Next and `Alt+ArrowLeft` MUST move a Next item to Current.

#### Scenario: the week-move icon moves an item

- **WHEN** the lead hovers an eligible Current item and activates its week-move icon
- **THEN** the occurrence moves to Next through the canonical draft save path
- **AND** it keeps its stored progress, text, and stable identity

#### Scenario: a Next item is moved to Current

- **WHEN** the lead activates the week-move icon on a Next item
- **THEN** the occurrence is placed in Current with its stored progress and text preserved
- **AND** no continuation verdict or Current result is synthesized

#### Scenario: pointer drag moves a card between week columns

- **GIVEN** the dragged Current card carries no stored `nextStepText`
- **WHEN** the lead drags it and drops it on the `Next week` column of its unit or on that week's shared header
- **THEN** the occurrence moves to Next through the canonical draft save path
- **AND** focus-independent keyboard users reach the same move via the icon or `Alt+ArrowRight`

#### Scenario: a drop on a saved next step acknowledges the plan in place

- **GIVEN** a Current card carries a stored `nextStepText`
- **WHEN** the lead drops it on the `Next week` zone of its unit
- **THEN** the occurrence keeps its Current placement, text, stored progress, and `stableId`, and only `carriedOver` clears through the canonical draft save
- **AND** no Next occurrence is created and the lead is told the work is already planned for the next week

#### Scenario: a drag to another product reassigns the record when verification confirms support

- **GIVEN** the contract verification in tasks §1 confirmed that the canonical draft path and the lead's permissions accept a unit reassignment on the current baseline
- **AND** the target unit owns every stage the dragged record carries
- **WHEN** the lead drops a card on the `This week` column of a different reporting unit assigned to the lead
- **THEN** the record is placed in that unit through the canonical draft save path with identity and progress preserved

#### Scenario: a cross-unit drop onto a unit without the record's stages is refused

- **GIVEN** unit reassignment is verified and the dragged Product item carries a stage the target unit does not own
- **WHEN** the lead drops it onto the target unit's column
- **THEN** no write is performed and the item keeps its unit, week, and stages
- **AND** the refusal explains the stage mismatch and points to the Details editor where the unit and a stage of the target unit save together

#### Scenario: an unconfirmed cross-unit drop is not offered

- **GIVEN** the contract verification in tasks §1 did not confirm unit reassignment on the current baseline
- **WHEN** the lead starts dragging an Overview card
- **THEN** only the week drop zones of the record's own reporting unit render
- **AND** no cross-unit write path is offered

#### Scenario: an occupied target rejects the move

- **GIVEN** a Next occurrence with the same `stableId` already exists
- **WHEN** the lead moves the Current item to Next by icon, keyboard, or drag
- **THEN** the move is rejected and no occurrence is written
- **AND** the item stays in its original week and the rejection is explained

#### Scenario: no destination exists beyond the next week

- **WHEN** the lead looks for any icon, drag target, or shortcut that would place a record further than Next week
- **THEN** none is rendered and no write path accepts such a placement

#### Scenario: Alt+Arrow moves the focused card

- **GIVEN** keyboard focus is on an editable Current item card
- **WHEN** the lead presses Alt+ArrowRight
- **THEN** the card moves to Next and focus follows the moved card
- **WHEN** the lead then presses Alt+ArrowLeft while focus stays on the card
- **THEN** the card moves back to Current

#### Scenario: a shortcut with no applicable direction does nothing

- **GIVEN** keyboard focus is on a Current item card
- **WHEN** the lead presses Alt+ArrowLeft
- **THEN** no move is performed and the item stays Current
- **AND** no keyboard shortcut is applicable from or toward Previously planned content

#### Scenario: edit and comment icons reach the existing flows

- **WHEN** the lead activates the edit icon on an editable item
- **THEN** the canonical item editor opens in a dialog with that item selected
- **AND** no nested menu is needed to reach edit, move or the stage label
- **WHEN** the lead activates the comment icon
- **THEN** the existing record comment flow opens for that record

### Requirement: A completed week move MUST offer Undo in its notification

After a move completed by icon, keyboard, or pointer drag — a week change, a cross-unit reassignment, or a drop that changes only the reporting unit — the confirmation notification MUST offer an Undo action. Activating Undo MUST issue a reverse move of the same occurrence back to the reporting unit and week it occupied before the move, through the same canonical draft save path; the unit is part of the reverse whenever the completed move changed it. The notification Undo and the persistent `Undo` button of `lead-weekly-guided-flow` control the same single pending reverse: activating either performs the reverse move once, after which neither control offers it and a further activation writes nothing. If the reverse move is rejected, the notification MUST report the failure and the item MUST stay in the server's current week. This notification Undo MUST NOT be offered for inline text edits (their Undo is the persistent toolbar `Undo` of `lead-weekly-guided-flow`), and it is scoped to single moves: it is never presented for the Step 1 guided apply.

#### Scenario: Undo returns the item to its week

- **WHEN** an icon move of an eligible Current item to Next completes
- **AND** the lead activates Undo in the move confirmation
- **THEN** the occurrence is moved back to Current through the canonical draft save path
- **AND** the notification confirms the return

#### Scenario: Undo reverses a completed drag

- **WHEN** a drag move between week columns completes
- **AND** the lead activates Undo in its notification
- **THEN** the occurrence returns to its prior week and prior reporting unit through the canonical draft save path

#### Scenario: Undo restores the unit of a cross-unit drop

- **GIVEN** a verified cross-unit drop placed a record in another reporting unit assigned to the lead
- **WHEN** the lead activates Undo in the drop notification
- **THEN** the record returns to its original reporting unit and week together through the canonical draft save path

#### Scenario: the shared Undo is consumed once

- **GIVEN** a completed move offers Undo in its notification while the persistent header `Undo` mirrors the same pending reverse
- **WHEN** the lead activates either control, and then activates the other
- **THEN** exactly one reverse move was written
- **AND** the second activation performs no write and neither control offers that Undo again

#### Scenario: Undo is refused when the occurrence changed

- **GIVEN** a move to Next completed and its Undo is still available
- **AND** the occurrence was edited or moved again afterwards
- **WHEN** the lead activates Undo
- **THEN** no reverse move is applied
- **AND** the notification reports that the move can no longer be undone
- **AND** the item stays in the server's current week

### Requirement: Overview item actions MUST be visible and tappable on touch devices

On a touch device, Report Overview item actions MUST NOT depend on pointer hover: the icon cluster MUST be visible without hover and operable by tap, and tapping the item's text MUST open the inline editor. Dragging is a pointer-device affordance only: on touch, no long-press or drag gesture MAY start a card move and no drag handle is rendered. Where a narrow layout visually omits row-level move or continuation icons, the Details control MUST offer those commands with touch-size targets, and controls that remain in the row but visually subdued MUST stay in the accessibility tree and Tab order.

#### Scenario: icons are visible and tappable without hover

- **WHEN** the Overview renders editable items on a touch device
- **THEN** each item's icon cluster is visible without hover
- **AND** tapping the week-move icon performs the move and tapping the edit icon opens the canonical editor dialog

#### Scenario: no card starts a drag

- **WHEN** the lead long-presses or drags an Overview card with touch
- **THEN** no drag starts and no move is performed
- **AND** the card renders no drag handle

#### Scenario: narrow layouts keep collapsed commands operable

- **GIVEN** a phone-width Overview hides the row move and continuation icons
- **WHEN** the lead opens the item's Details control
- **THEN** both commands are operable by tap and by keyboard with touch-size targets

## ADDED Requirements

### Requirement: Pause and resume from the Overview MUST be explicit and bounded

Pausing a record from the Overview MUST be an explicit lead action written as the canonical paused tuple with the required non-blank pause reason (`item-progress-lifecycle`) through the canonical draft save path; no Overview flow may pause, postpone, or otherwise change a record's status because the lead left it untouched, and the automatic carry-over system pause projection in `carry-over-automation` remains the only automatic path. Resuming a paused record MUST name an explicit target week (`This week` or `Next week`). A lead-paused record and an automatically paused projection MUST remain distinguishable in the Overview.

#### Scenario: An explicit pause stores a reason

- **WHEN** the lead activates Pause on an eligible item and supplies the required reason
- **THEN** the item moves to the pause register as paused through the canonical draft save path

#### Scenario: Untouched work keeps its status

- **GIVEN** the guided flow shows an item the lead never acts on
- **WHEN** the lead submits the report
- **THEN** no pause, postponement, or status change was written for that item beyond the canonical submit rules

#### Scenario: Resume names the target week

- **WHEN** the lead resumes a paused record by choosing `Next week`
- **THEN** the record becomes the Next occurrence of its lineage with the pause reason cleared per canonical rules
