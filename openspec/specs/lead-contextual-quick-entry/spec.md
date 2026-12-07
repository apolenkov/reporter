# lead-contextual-quick-entry Specification

## Purpose

Keeps a Lead in context when a quick entry grows into a detailed record: the form retains the entry week, and narrow risk and decision capture stays usable on a phone.

## Requirements

### Requirement: Contextual details retain the entry week

The detailed form opened from quick entry MUST retain and display the source week, without offering a second week selector. Narrow risk and decision creation MUST use a keyboard-accessible single-choice control styled for the application, identify the optional detail fields and retain the existing draft rules.

#### Scenario: A Lead opens More details from Next week

- **WHEN** the Lead enters text and opens More details
- **THEN** the form identifies Next week, preserves the text and saves to that week

#### Scenario: A Lead switches record type on a phone

- **WHEN** the Lead selects Decision in the short risk form
- **THEN** the typed text and eligible context survive and the decision fields appear
