## MODIFIED Requirements

### Requirement: Slide author marks reflect the selected author scope

Every record on a slide MUST name its author by the short name of
`user-name-display`, in Mine, Everyone, Product and Leads scope alike. A missing
author MUST be named as unknown and MUST NOT be replaced with the last editor.

#### Scenario: a lead views their own Mine slide

- **WHEN** the lead deck is scoped to Mine
- **THEN** every record names the lead

#### Scenario: a lead switches to Everyone

- **WHEN** the lead deck is scoped to Everyone
- **THEN** every record names its own author, co-owners included

#### Scenario: a multi-author slide is reviewed outside the lead Mine scope

- **WHEN** a head or viewer reviews records of different authors
- **THEN** each record names its author, also when neighbours share one

## REMOVED Requirements

### Requirement: Presentation density paginates every product record

**Reason**: The split by record count and the density choice are replaced by a split by text height.

**Migration**: See `meeting-slide-layout`, "Long products continue on the next slide without losses".

### Requirement: Clamped slide rows provide persistent full-text disclosure

**Reason**: Texts are never clamped, so there is nothing to expand.

**Migration**: See `meeting-slide-layout`, "A product slide fits the meeting screen".

### Requirement: Slide row metadata stays outside the prose flow

**Reason**: The rail with badges and stage marks is gone; the author follows the text.

**Migration**: See `meeting-slide-layout`, "Slide columns start with blockers and risks".
