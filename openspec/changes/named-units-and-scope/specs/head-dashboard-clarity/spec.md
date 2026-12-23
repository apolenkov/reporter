## MODIFIED Requirements

### Requirement: The risk card names what it counts

The Risks & Blockers card MUST name its unit as issues, the unit of the Blocked &
At Risk list, and MUST state how many products they belong to. When any counted
section is a draft, the card MUST say that drafts are included; otherwise it MUST
say that only submitted sections are counted. The same facts MUST be part of its
accessible name. A Blocked & At Risk list with rows MUST name the same selection. Without issues
the card MUST say in one sentence where there are none: in the submitted sections,
or with drafts included.

#### Scenario: Issues come from submitted and draft sections

- **WHEN** 11 issues of 7 products are counted and at least one section is a draft
- **THEN** the card says that there are 11 issues in 7 products, drafts included
- **AND** the list says that drafts are included

#### Scenario: Every counted section is submitted

- **WHEN** 11 issues of 7 products are counted and no section is a draft
- **THEN** the card says that there are 11 issues in 7 products, submitted only
- **AND** the list says that only submitted sections are counted

#### Scenario: Submitted sections hold no issues

- **WHEN** no issue is counted and no section is a draft
- **THEN** the card says that there are no issues in the submitted sections

#### Scenario: No issues with drafts counted

- **WHEN** no issue is counted and at least one section is a draft
- **THEN** the card says that there are no issues, drafts included
