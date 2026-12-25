# report-overview-disclosure Specification

## Purpose

Make the report’s overview surfaces say what the report delivers: the no-content empty state for empty published reports, a Portfolio Overview that lists every delivered product, tiles that disclose what drafts add, and count lines that name whether drafts or only submitted sections are counted.

## Requirements

### Requirement: A published report without section content shows the no-content empty state

The weekly report surface MUST render the no-content empty state for a published
report whose sections have no content at all, the same as for a live report.
The Portfolio Overview MUST NOT render an empty grid in place of that state. The
empty state copy MUST follow the same rule as the live case: it distinguishes
absent content from absent submissions.

#### Scenario: published report with no content shows the empty state

- **GIVEN** a published report whose read model has no product content and no
  activity content
- **WHEN** a viewer opens the weekly report
- **THEN** the no-content empty state is shown
- **AND** no empty Portfolio Overview grid is rendered

#### Scenario: published report with content is unchanged

- **GIVEN** a published report with at least one product or activity content item
- **WHEN** a viewer opens the weekly report
- **THEN** the no-content empty state is not shown
- **AND** the Sections body and Portfolio Overview render as before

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

### Requirement: The report overview names the sections it counts

The Portfolio Overview and the Reporters Overview MUST say that drafts are
included when any section of the report the reader receives is a draft, and that
only submitted sections are counted otherwise. The Sections filter MUST NOT
change this line.

#### Scenario: A draft section is part of the overview

- **WHEN** a report with one draft section is opened
- **THEN** the overview says that drafts are included

#### Scenario: The reader switches the Sections filter

- **WHEN** a report with a draft section is filtered to Submitted and then to All
- **THEN** the overview says that drafts are included in both states

#### Scenario: Every section is submitted

- **WHEN** every section of the report is submitted
- **THEN** the overview says that only submitted sections are counted

### Requirement: The list without positions and the printed summary name their selection

The line that counts products without positions MUST say that drafts are included
when any section of the report the reader receives is a draft, and that only
submitted sections are counted otherwise, whatever the Sections filter shows. The
printed Executive Summary MUST say the same about the sections of the printed
report.

#### Scenario: Products without positions under the Submitted filter

- **WHEN** a report with a draft section is filtered to Submitted
- **THEN** the line that counts products without positions says that drafts are included

#### Scenario: The printed report holds a draft section

- **WHEN** a report with a draft section is printed
- **THEN** the Executive Summary says that drafts are included

#### Scenario: The printed report holds submitted sections only

- **WHEN** every section of the printed report is submitted
- **THEN** the Executive Summary says that only submitted sections are counted
