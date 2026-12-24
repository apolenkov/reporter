## ADDED Requirements

### Requirement: Slides add the statuses of co-owners

The lead's overview MUST answer from the lead's own section only. The lead's slides
MUST show the worst of that status and the statuses of the co-owners' stages on the
same product, in both record visibility modes. This is the only difference allowed
between surfaces that show one week of one lead, and it MUST only raise a status,
never lower it.

#### Scenario: A co-owner reports a blocker

- **GIVEN** a product that is on track in the lead's section and blocked in the section of a co-owner
- **WHEN** the lead opens the overview and the slides
- **THEN** the overview shows the product on track
- **AND** the slides show it blocked, with the visibility mode on either value

#### Scenario: A co-owner reports nothing worse

- **GIVEN** a product blocked in the lead's section and on track in the section of a co-owner
- **WHEN** the lead opens the slides
- **THEN** the product is blocked
