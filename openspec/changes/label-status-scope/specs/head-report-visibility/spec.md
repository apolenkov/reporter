## ADDED Requirements

### Requirement: The live Portfolio Overview lists every delivered product

The live Portfolio Overview MUST contain every active product owned by the
reader's groups and every product that a delivered section owns or references.
The delivered sections are the ones the reader's group scope already admits; the
overview MUST NOT read further sections or products to build this list. A product
owned by a group other than the group of every delivered section that owns it MUST
be labeled as another group's product. A product found in no delivered section and
outside the reader's groups MUST NOT appear.

#### Scenario: A lead reports on another group's product

- **GIVEN** a delivered section owns a blocked product whose owner is another group
- **WHEN** the head opens the live report
- **THEN** the Portfolio Overview lists that product as blocked
- **AND** the tile says that the product belongs to another group

#### Scenario: A foreign section stays outside the overview

- **GIVEN** a lead of another group reports on that group's product
- **WHEN** a head without access to that group opens the live report
- **THEN** neither the section nor its product appears in the response

### Requirement: An overview tile discloses what drafts add to its status

On a live report under review, a Portfolio Overview tile with content MUST state
the status that submitted sections alone give its product when it differs from the
shown status, and MUST say that the product appears in drafts only when no
submitted section reports on it. The tile keeps the status over all sections. A
tile whose status is the same without drafts MUST NOT carry a note. The Sections
filter MUST NOT change the note.

#### Scenario: A draft blocks a product that is on track in submitted sections

- **GIVEN** a submitted section reports a product on track and a draft blocks it
- **WHEN** the head opens the live report
- **THEN** the tile reads Blocked
- **AND** the tile says that submitted sections alone give On track

#### Scenario: Only a draft reports on a product

- **WHEN** no submitted section reports on a product with draft content
- **THEN** its tile says that the product appears in drafts only
