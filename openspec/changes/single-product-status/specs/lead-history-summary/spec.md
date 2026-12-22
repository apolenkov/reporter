## MODIFIED Requirements

### Requirement: History traffic-light totals match the report's effective status

Each personal history entry's traffic-light totals MUST count every owned
product by the same effective status the report shows for it. For a live section
that is the single rule of `status-risk-unification`; for a published week it is
the status frozen with the publication. Totals MUST NOT be counted from the raw
stored product status rows. Every entry MUST also carry the number of products
marked red or yellow without a covering risk, the card MUST state that number when
it is not zero, and the number MUST NOT change the totals.

#### Scenario: A blocked risk turns the card red

- **WHEN** a live section's product has a stored green status and a Blocked
  risk covering one of its owned stages
- **THEN** the history card counts that product as red, not green

#### Scenario: A red mark without a risk is counted apart

- **WHEN** a live section's stage is stored red and no complete risk covers it
- **THEN** the history card counts the product as on track
- **AND** the card says that one product is marked without a risk
