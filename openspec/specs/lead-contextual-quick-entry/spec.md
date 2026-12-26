# lead-contextual-quick-entry Specification

## Purpose

Keeps a Lead in context when a quick entry grows into a detailed record: the form retains the entry week, and narrow risk and decision capture stays usable on a phone.

## Requirements

### Requirement: A repeated quick entry warns instead of saving quietly

Creating a new item whose text repeats an existing entry of the same parent and week — ignoring casing and repeated spaces — MUST NOT save quietly. The save MUST be held with a visible "already exists" notice that offers to add it anyway, and the form MUST stay open with its text so nothing typed is lost. Editing an existing record and parents or weeks with no comparable entries MUST be unaffected.

#### Scenario: The lead re-enters a record the week already has

- **WHEN** the lead saves a new item whose text matches an existing entry of the same product and week except for casing or spacing
- **THEN** nothing is saved and the lead sees that the record already exists
- **AND** choosing Add anyway saves the entry and closing the notice keeps the typed text in the form

### Requirement: Contextual details retain the entry week

The detailed form opened from quick entry MUST retain and display the source week, without offering a second week selector. Narrow risk and decision creation MUST use a keyboard-accessible single-choice control styled for the application, identify the optional detail fields and retain the existing draft rules.

#### Scenario: A Lead opens More details from Next week

- **WHEN** the Lead enters text and opens More details
- **THEN** the form identifies Next week, preserves the text and saves to that week

#### Scenario: A Lead switches record type on a phone

- **WHEN** the Lead selects Decision in the short risk form
- **THEN** the typed text and eligible context survive and the decision fields appear
