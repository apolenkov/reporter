## ADDED Requirements

### Requirement: The red product roll-up is worded by the reading surface

The product-level red roll-up MUST reach clients as a typed signal without a
sentence. The report, its print view and the dashboard MUST take the sentence from
the dictionary of the reader's language. The sentence MUST say that the product is
red without a recorded blocker and MUST NOT claim who set the status. In the
report the row MUST carry the Blocked badge, which agrees with the red status in
the product header.

#### Scenario: A Russian reader opens a red product without a blocker

- **WHEN** a product is red and no blocked risk is recorded for it
- **THEN** Risks & Blockers opens with a Russian sentence about the missing blocker
- **AND** the row and the product header both read Blocked in Russian
