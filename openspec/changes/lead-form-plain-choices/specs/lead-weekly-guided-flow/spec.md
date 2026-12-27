## ADDED Requirements

### Requirement: A finished save keeps the cursor where the lead is

A save that finishes MUST NOT move the cursor out of another field the lead has moved to. Text typed
while a save runs MUST wait and be saved after it.

#### Scenario: The lead types on while a save runs

- **WHEN** the lead saves a record, moves to another field and types before the save finishes
- **THEN** the cursor stays in that field and the typed text is saved after the first save
