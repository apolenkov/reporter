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
