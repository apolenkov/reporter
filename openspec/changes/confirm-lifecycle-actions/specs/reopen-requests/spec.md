## ADDED Requirements

### Requirement: The return request dialog promises only delivered feedback

The request dialog on the lead form MUST tell the lead that the head sees the
request and that the section opens for editing in this report after approval. It
MUST NOT promise an email or another notification that the product does not send,
and MUST NOT promise the head's note, because the lead form does not show it.

#### Scenario: A lead opens the request dialog

- **WHEN** a lead opens Request reopen
- **THEN** the dialog explains who sees the request and what happens after approval
- **AND** it mentions neither an email nor a note from the head
