## ADDED Requirements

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
