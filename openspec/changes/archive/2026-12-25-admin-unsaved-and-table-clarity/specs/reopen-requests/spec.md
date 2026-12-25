## ADDED Requirements

### Requirement: Reopen response drafts are kept per request

Each reopen request MUST own its response note draft. Starting a response on
another request, switching between requests or cancelling and reopening a
response form MUST NOT erase another request's note. Reopening the same request
MUST show its previous unsaved note. A successful decision MUST clear only the
answered request's draft; a failed decision MUST keep that request's note.

#### Scenario: Switch between two request notes

- **GIVEN** Alice has a typed response note
- **WHEN** the reviewer starts a response on Bob's request without sending Alice's
- **THEN** Bob's form is empty
- **AND** returning to Alice shows her typed note again

#### Scenario: Cancel keeps the note for later

- **GIVEN** the reviewer typed a note for Alice
- **WHEN** the reviewer cancels the response form and opens it again
- **THEN** Alice's note is still present

#### Scenario: A successful decision clears only its own draft

- **GIVEN** Alice and Bob each have an unsent response note
- **WHEN** the reviewer sends Alice's decision successfully
- **THEN** Alice's note is cleared
- **AND** Bob's note remains when his form is opened

#### Scenario: A failed decision keeps the note

- **WHEN** Alice's response fails
- **THEN** Alice's note remains visible and editable
