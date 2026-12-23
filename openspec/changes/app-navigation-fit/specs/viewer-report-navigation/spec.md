## ADDED Requirements

### Requirement: The menu highlights where the viewer came from

A report page opened through the Status entry MUST highlight Status. A report
page opened any other way MUST highlight History. The first breadcrumb link MUST
carry the same name as the menu entry it leads to.

#### Scenario: A viewer opens a past week

- **WHEN** a viewer opens a published report from History
- **THEN** History is the highlighted menu entry and the breadcrumb starts with History

#### Scenario: A viewer opens the current report

- **WHEN** a viewer activates Status and is redirected to the report
- **THEN** Status is the highlighted menu entry
- **AND** it stays highlighted when the viewer changes the view, the scope or the archive switch of that report
