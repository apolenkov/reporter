## MODIFIED Requirements

### Requirement: Overview cards MUST expose their actions flat, one click and one menu level

The `/reporter/report/:reportId` Report Overview MUST keep the three temporal weeks in read-only projections and MUST show the `This week` and `Next week` columns on editable week-page cards. Each editable Current or Next item MUST rest as one status icon followed by its text, with its stage badges below the text. When Done is directly available, the status icon MUST mark the item done in one click. Otherwise the interactive icon MUST open the status menu. The adjacent All statuses button MUST always open that menu for editable statuses; when the item can take a terminal outcome, that same menu MUST end with an outcome entry that opens the existing outcome flow, and no separate "Update status" entry MUST exist. The outcome entry MUST follow the existing eligibility: never on Previous rows, an unconfirmed carry, or a derived Next projection. On pointer hover, keyboard focus within the item, or an open control, a row of icon buttons MUST appear without changing the card's layout or the text's width (on hover devices it floats over the card's corner and steps aside while the inline text editor has focus): Edit (pencil), the week move, the stage label control for Product items whose unit owns more than one stage, the record comment action, and the Plan or Restore recovery action where it applies. Hidden controls MUST stay in the accessibility tree and the Tab order. No control on a Current or Next card MUST open a nested menu, and no overflow menu MUST exist there; the Previously planned verdict controls of `lead-plan-verdict` keep their own menu. On devices without hover the row MUST be visible at all times. On the lead week page nothing in this requirement waits for hover: every control the sentence above reveals rests visible at all times in a quiet colour. The stage control MUST list only the unit's owned stages, MUST write through the current draft with every other item field preserved, and MUST NOT remove a Product item's last stage. Activity items MUST NOT render a stage control. Operating the status menu or a row control with a keyboard MUST return focus to the triggering control, and the columns MUST stay visible without document-level horizontal overflow. Updating an unconfirmed carried item through the status menu MUST clear its unconfirmed marker without a separate Confirm action. Previously planned content MUST remain read-only: no control in that column edits, moves or changes the status of the prior-week occurrence; the verdict controls defined by `lead-plan-verdict` write only the selected week's occurrence.

#### Scenario: an ordinary active item is shown

- **WHEN** Overview renders an editable Current or Next item with no restore or historical-replan state
- **THEN** it shows the status icon, its text and its stage badges
- **AND** no text button and no metadata line is visible until hover or focus

#### Scenario: actions appear on hover without moving the layout

- **WHEN** the lead hovers the item or moves keyboard focus into it
- **THEN** Edit, the week move and the stage control become visible in one row
- **AND** the card and its neighbours keep their size and position
- **AND** no "More actions" control is rendered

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

#### Scenario: the week page row rests visible

- **WHEN** the lead week page renders an editable record with a pointer device
- **THEN** its detail pencil and its unit's header actions are visible at rest in a quiet colour and brighten on hover or focus
- **AND** the row's hover band stays inside its column

#### Scenario: Done is one click on the icon

- **GIVEN** an editable Current item that is not Done, has no risk, open input or terminal outcome
- **WHEN** the lead clicks its status icon
- **THEN** the item is marked Done, and the undo offer follows
- **AND** every other status sits in the adjacent all-statuses menu
