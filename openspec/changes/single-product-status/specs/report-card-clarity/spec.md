## ADDED Requirements

### Requirement: The unbacked mark is worded by the reading surface

The unbacked mark MUST reach clients as a typed signal without a sentence. The
report, its print view, the slides, the lead overview and the dashboard MUST take the
note from the dictionary of the reader's language and MUST NOT claim who set the
mark. The note MUST read as true next to any status: another stage or author of the
same product may have a recorded blocker. In the report the note MUST stand in the product header and in the Portfolio
Overview tile, next to the status. It MUST NOT open Risks & Blockers and MUST NOT
carry a Blocked or At risk badge. The Portfolio Overview MUST state the number of
products with a mark when it is not zero.

#### Scenario: A Russian reader opens a product marked red without a risk

- **WHEN** a live product is marked red and no risk is recorded for it
- **THEN** its header reads on track in Russian and carries a Russian note about the missing blocker
- **AND** Risks & Blockers has no row for the mark
