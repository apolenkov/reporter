## ADDED Requirements

### Requirement: Week controls keep a stable position

The editable week MUST use the same header and columns for every reporting unit. Only assigned stages appear. The name, status, emphasized error count and record counts precede any name edit control. The add and fold controls MUST stay aligned independently of the summary. Clicking non-interactive header content MUST toggle the existing disclosure without interfering with text selection or other buttons.

#### Scenario: The lead selects a different status

- **WHEN** a lead changes the status of an editable item
- **THEN** one status icon and one menu arrow remain, with the current choice checked in the menu
- **AND** the text starts at the same position and a reason prompt opens below it without narrowing it
