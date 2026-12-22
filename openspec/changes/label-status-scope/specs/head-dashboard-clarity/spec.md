## ADDED Requirements

### Requirement: The risk card names what it counts

The Risks & Blockers card MUST name its unit as issues, the unit of the Blocked &
At Risk list, and MUST state how many products they belong to. When any counted
section is a draft, the card MUST say that drafts are included. The same facts MUST
be part of its accessible name.

#### Scenario: Issues come from submitted and draft sections

- **WHEN** 11 issues of 7 products are counted and at least one section is a draft
- **THEN** the card says that there are 11 issues in 7 products, drafts included

### Requirement: A lead row shows the status of the lead's own section

A Period Summary row MUST show the worst product status of that lead's own
section, labeled as a product status. It MUST NOT attribute a co-author's status of
a shared product to the lead.

#### Scenario: A co-author blocks a shared product

- **GIVEN** two leads report on one product, one as on track and one as blocked
- **WHEN** the head reads the Period Summary
- **THEN** only the lead who reported the blocker has the Blocked status
