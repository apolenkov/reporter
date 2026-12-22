## ADDED Requirements

### Requirement: The dashboard states unbacked marks apart from issues

The Blocked & At Risk list and the Risks & Blockers counts MUST contain only issues
backed by a recorded risk. The Risks & Blockers card MUST state the number of
products marked without a risk as a separate number when it is not zero, also in its
accessible name. A product card in the list whose product also carries an unbacked
mark MUST show the note under its name. A Period Summary row MUST state how many
products of that lead's own section carry an unbacked mark, and its details MUST
name each of them with the note, because the list of issues leaves out a product that
is only marked.

#### Scenario: A product is only marked red

- **WHEN** a product is marked red and no risk is recorded for it
- **THEN** the list has no row for it and the blocked and at-risk counts stay the same
- **AND** the card says that one product is marked without a risk
- **AND** the details of the lead who marked it name the product with the note

## REMOVED Requirements

### Requirement: The product-level red roll-up does not duplicate stage rows

**Reason**: The product-level red roll-up no longer exists, so there is no row to suppress or to label "Flagged".
**Migration**: "The dashboard states unbacked marks apart from issues".

### Requirement: A product card header names the source of its red status

**Reason**: The header status is the worst of the listed issues; a red header without a blocked row can no longer occur.
**Migration**: The note under the product name discloses an unbacked mark.
