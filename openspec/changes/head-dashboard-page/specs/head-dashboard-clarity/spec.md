## REMOVED Requirements

### Requirement: The Blocked & At Risk issues are grouped into per-product cards

**Reason**: The urgent card lists issues as rows, one per risk, so the reason is readable without opening a
product card.

**Migration**: `head-week-page`, "The urgent card MUST hold issues and return requests".

## MODIFIED Requirements

### Requirement: The dashboard states unbacked marks apart from issues

The issue list and the blocker and risk figures MUST contain only issues backed by a recorded risk. A
product in the list that also carries an unbacked mark MUST show the note under the reason of its first row
once the list is expanded, and MUST NOT show it in the preview. A queue row MUST state how many products of
that lead's own section carry an unbacked mark, and its details MUST name each of them with the note,
because the list of issues leaves out a product that is only marked. The line under the queue MUST state the
number of products marked without a risk when it is not zero.

#### Scenario: A product is only marked red

- **WHEN** a product is marked red and no risk is recorded for it
- **THEN** it is not counted as an issue
- **AND** the lead's row counts it and the row details name it with the note

### Requirement: The risk card names what it counts

The blocker and risk figures MUST each name their unit and state how many products their issues belong to.
The urgent card MUST say whether draft sections are included, and a zero figure MUST say the same.

#### Scenario: Issues come from submitted and draft sections

- **WHEN** issues are counted and at least one section is a draft
- **THEN** the urgent card says that drafts are included

#### Scenario: Every counted section is submitted

- **WHEN** issues are counted and no section is a draft
- **THEN** the urgent card says that only submitted sections are counted

#### Scenario: Submitted sections hold no issues

- **WHEN** no issue is counted and no section is a draft
- **THEN** the urgent card says that there are no issues in the submitted sections

#### Scenario: No issues with drafts counted

- **WHEN** no issue is counted and at least one section is a draft
- **THEN** the urgent card says that there are no issues, drafts included
