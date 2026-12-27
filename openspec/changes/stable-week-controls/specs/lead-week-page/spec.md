## ADDED Requirements

### Requirement: Week controls keep a stable position

The editable week MUST use the same header and columns for every reporting unit. Only assigned stages appear. The name keeps its own line with any name edit control; the status, the record counts and what the report still needs from the card stand on a line under it. What is missing MUST be said in words (`Nothing for this week yet`, `A record needs a status`, `A record is unfinished`), not as a number of errors. The add and fold controls MUST stay aligned independently of the summary. Clicking non-interactive header content MUST toggle the existing disclosure without interfering with text selection or other buttons.

#### Scenario: The lead selects a different status

- **WHEN** a lead changes the status of an editable item
- **THEN** one status icon and one menu arrow remain, with the current choice checked in the menu
- **AND** the text starts at the same position and a reason prompt opens below it without narrowing it
