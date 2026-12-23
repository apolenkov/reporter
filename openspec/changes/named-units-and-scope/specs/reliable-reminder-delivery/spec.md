## ADDED Requirements

### Requirement: Russian letters ask to send a section

Russian reminder and escalation letters MUST ask the reader to send the report
section and MUST call a missing one not sent, with the matching plural form.

#### Scenario: A deadline reminder

- **WHEN** a Russian deadline reminder is rendered
- **THEN** it asks to send the section by the deadline

#### Scenario: One section is missing

- **WHEN** a Russian escalation reports one missing section
- **THEN** its subject names "1 неотправленный раздел"
