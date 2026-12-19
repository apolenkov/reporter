## MODIFIED Requirements

### Requirement: Overview cards MUST expose their actions flat, one click and one menu level

The `/lead/report/:reportId` Report Overview MUST keep the three temporal columns (Previously planned, Current, Next); inside the guided `Write & plan` step only the two editable week columns of each unit are shown, as `lead-weekly-guided-flow` defines, and Previously planned content is not part of that step. Each editable Current or Next item MUST rest as one status icon followed by its text, with its stage badges below the text. The status icon MUST open a menu of statuses; when the item can take a terminal outcome, that same menu MUST end with an outcome entry that opens the existing outcome flow, and no separate "Update status" entry MUST exist. The outcome entry MUST follow the existing eligibility: never on Previous rows, an unconfirmed carry, or a derived Next projection. On pointer hover, keyboard focus within the item, or an open control, a row of icon buttons MUST appear without changing the card's layout or the text's width (on hover devices it floats over the card's corner and steps aside while the inline text editor has focus): Edit (pencil), the week move, the Continue command from `tracked-work-continuation`, the Pause command, the stage label control for Product items whose unit owns more than one stage, the record comment action, the Plan or Restore recovery action where it applies, and one `···` Details control. The Details control MUST open the canonical item editor dialog for that record — a single-level dialog, never a nested menu — exposing the unit (shown for context; changeable only where the contract verification in tasks §1 confirmed unit reassignment, the verdict that also gates a cross-unit drop in `lead-overview-week-moves`), status, stage, priority where the canonical editor accepts it, comments and development history, the week-move commands, the Continue command from `tracked-work-continuation` on an eligible record, and the entry points that create a unit-level Risk or Decision through the canonical Risks & Decisions dialogs. When the unit control is changeable, selecting a different unit MUST re-list the stage options to exactly the stages that unit owns, and the dialog MUST refuse to save a record whose carried stages the selected unit does not accept. Hidden controls MUST stay in the accessibility tree and the Tab order; a narrow layout MAY visually omit the row move and continuation icons only while the Details control offers those commands with keyboard and touch access, and the Continue icon MUST stay in the row until the tasks §1 verification confirms that Details can offer Continue through the existing command path. Beyond the Details control no control on a Current or Next card MUST open a nested menu and no additional overflow menu MUST exist there; the Previously planned verdict controls of `lead-plan-verdict` keep their own menu. On devices without hover the row MUST be visible at all times. The stage control MUST list only the unit's owned stages, MUST write through the current draft with every other item field preserved, and MUST NOT remove a Product item's last stage. Activity items MUST NOT render a stage control. Operating the status menu or a row control with a keyboard MUST return focus to the triggering control, and the lineage layout in force (the three temporal columns, or the guided step's adaptive week columns) MUST stay visible without document-level horizontal overflow. Updating an unconfirmed carried item through the status menu MUST clear its unconfirmed marker without a separate Confirm action. Previously planned content MUST remain read-only: no control in that column edits, moves or changes the status of the prior-week occurrence; the verdict controls defined by `lead-plan-verdict` write only the selected week's occurrence.

#### Scenario: an ordinary active item is shown

- **WHEN** Overview renders an editable Current or Next item with no restore or historical-replan state
- **THEN** it shows the status icon, its text and its stage badges
- **AND** no text button and no metadata line is visible until hover or focus

#### Scenario: actions appear on hover without moving the layout

- **WHEN** the lead hovers the item or moves keyboard focus into it
- **THEN** every control of the row defined above, including Edit, the week move, the Continue command, the stage control where it applies and the `···` Details control, becomes visible in one row
- **AND** the card and its neighbours keep their size and position
- **AND** no "More actions" control beyond the single Details control is rendered

#### Scenario: the Details control opens the canonical editor at one level

- **WHEN** the lead activates `···` Details on an editable Current item
- **THEN** the canonical item editor dialog opens with that item selected, including history, the week-move commands and, on an eligible record, the Continue command
- **AND** no nested menu chain is presented and closing returns focus to the Details control

#### Scenario: the Details control keeps the unit read-only until reassignment is verified

- **GIVEN** the contract verification in tasks §1 did not confirm unit reassignment
- **WHEN** the lead opens Details on an editable item
- **THEN** the unit is shown without a control to change it
- **AND** no unit reassignment write is offered from the dialog

#### Scenario: changing the unit in Details keeps the stage set valid

- **GIVEN** the unit control in the Details editor is changeable per the tasks §1 verdict
- **WHEN** the lead selects a different unit for a Product item
- **THEN** the stage options list only the stages owned by the selected unit
- **AND** the save is refused until the item carries no stage outside the selected unit's set

#### Scenario: narrow layouts collapse row icons into Details

- **GIVEN** a narrow viewport visually omits the row move and continuation icons
- **WHEN** the lead opens the item's Details control
- **THEN** both commands are operable there with keyboard and touch
- **AND** no Overview command exists that is reachable only by pointer drag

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
- **AND** the lineage layout in force remains visible without document-level horizontal overflow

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
