# lead-contextual-quick-entry Specification

## Purpose

Lets a Lead open the detailed form from quick entry without losing the entry week or the typed text, and create risks and decisions with a keyboard-accessible single-choice control.

## Requirements

### Requirement: Contextual details retain the entry week

The detailed form opened from quick entry MUST retain and display the source week, without offering a second week selector. Narrow risk and decision creation MUST use a keyboard-accessible single-choice control styled for the application, identify the optional detail fields and retain the existing draft rules.

#### Scenario: A Lead opens More details from Next week

- **WHEN** the Lead enters text and opens More details
- **THEN** the form identifies Next week, preserves the text and saves to that week

#### Scenario: A Lead switches record type on a phone

- **WHEN** the Lead selects Decision in the short risk form
- **THEN** the typed text and eligible context survive and the decision fields appear
