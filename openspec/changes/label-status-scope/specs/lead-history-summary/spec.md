## ADDED Requirements

### Requirement: History discloses products without a status

Every personal and compiled history entry MUST carry the number of its products
without a status next to the on track, at risk and blocked counts, from the same
product set. A card MUST say that everything is on track only when at least one
product is on track and no product is at risk, blocked or without a status.
Otherwise its summary MUST name the number of products and the count of each
non-empty status, including products without a status. The summary rail MUST
disclose products without a status when there are any, and every row of its week
comparison MUST name what it counts: products, risk records or work records.

#### Scenario: A third of the products has no status

- **WHEN** a published week has 8 products on track and 4 without a status
- **THEN** the card says that 8 of its 12 products are on track and 4 have no status
- **AND** it does not say that everything is on track

#### Scenario: Every product is on track

- **WHEN** every product of a week has the on track status
- **THEN** the card says that everything is on track
