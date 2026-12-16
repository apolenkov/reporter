## MODIFIED Requirements

### Requirement: Keep reporting controls compact

The editable overview MUST present its workflow through the three interactive steps in `Report steps` (`Carry from last week`, `Write & plan`, `Preview & submit`) and keep chat, view and filter controls in View options. Week and stage labels MUST use This week and Stage. The detailed entry form MUST use Save. The bottom record summary MUST link to individual records in their units while creation stays with the parent. Risk and decision capture MUST use application-styled 44 px choices and a primary save action.

#### Scenario: A Lead looks for a risk or a different report view

- **WHEN** a record is listed in the summary
- **THEN** its link reveals the record at its reporting unit
- **AND** secondary viewing controls are accessible through View options

#### Scenario: A Lead switches between guided steps without leaving the report

- **WHEN** an editable Lead selects `Carry from last week`, `Write & plan`, or `Preview & submit` in `Report steps`
- **THEN** the page updates the active step inline while retaining autosave status, Undo, and Submit in the toolbar
