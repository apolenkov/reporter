## MODIFIED Requirements

### Requirement: Slide status renders exactly once per slide

The active slide header MUST render the slide's status exactly once. The strip card
MUST show the same status word with its icon. No other card or badge may repeat the
status of the active slide.

#### Scenario: a slide has a status

- **WHEN** a slide resolves to a Blocked, At risk, On track or No status state
- **THEN** its status renders once in the slide header
- **AND** its strip card shows the same word
- **AND** no other badge repeats it

### Requirement: Product scope preserves report-wide record provenance

Head Product scope MUST resolve Product identity across all lead sections using
owned and referenced Product metadata. Owned metadata MUST take precedence for
the displayed Product name. A record that references a Product owned in another
section MUST remain on that Product's slides with its original author, who MUST be
named beside the record. Content with no known Product home MUST use one synthetic
Shared identity and MUST NOT create duplicate Shared slides or duplicate counters.

#### Scenario: referenced decision resolves to another section's Product

- **WHEN** one section owns a Product and another section contributes a decision
  that references the same Product
- **THEN** that Product's slides contain the decision with its author's name
- **AND** the record identity remains intact

#### Scenario: unlinked Activity has status but no records

- **WHEN** a section contributes a status-only Activity with no linked Product
- **THEN** Product scope has one Shared slide for it
- **AND** a blocked or at-risk Activity is named there with its status
- **AND** no duplicate Shared slide or counter is created

## REMOVED Requirements

### Requirement: Hosted density selection belongs to report context chrome

**Reason**: Every slide fits the screen and paper has its own version, so there is nothing to choose.

**Migration**: See `meeting-slide-layout`, "A product slide fits the meeting screen".

### Requirement: Head Slides fills the report frame without poster-height waste

**Reason**: The slide has constant proportions instead of a 360px minimum that grows.

**Migration**: See `meeting-slide-layout`, "A product slide fits the meeting screen".

### Requirement: Head carousel exposes edge-aware navigation

**Reason**: The strip has no arrow buttons; Previous and Next stand in the show bar.

**Migration**: See `meeting-slide-layout`, "The strip lists every slide" and "The show has a bottom bar".

### Requirement: The head deck navigates via a top carousel

**Reason**: One strip serves the head, the viewer and the lead.

**Migration**: See `meeting-slide-layout`, "The strip lists every slide".

### Requirement: The active head slide keeps a visible fullscreen exit path

**Reason**: The floating exit button and the timed hint give way to a permanent bar.

**Migration**: See `meeting-slide-layout`, "The show has a bottom bar".

### Requirement: Head carousel cards show status and only a real coverage gap

**Reason**: A meeting reads status and slide number; missing fields are shown in the report.

**Migration**: See `meeting-slide-layout`, "The strip lists every slide".
