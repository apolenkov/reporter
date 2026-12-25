# lead-report-header-and-first-screen Specification

## Purpose

State the lead report’s lifecycle, deadline and time left once in the header, and keep the first screen lean: a stage legend collapsed behind a named button, the first record visible without scrolling, and equal-height guided step cards.

## Requirements

### Requirement: Lead report header states one lifecycle line

The lead report header MUST show one lifecycle state line near the title instead of repeating the same
state in a subtitle, a read-only notice, a toolbar status and a reopen pill. The line MUST read Draft,
Submitted with the submission date, or Published with the publication date. When a reopen is pending it
MUST add a reopen-requested suffix; when editing is unavailable it MUST add a read-only suffix. The
visible read-only duplicate MUST be removed while the reason editing is unavailable MUST remain
accessible. The state MUST NOT be conveyed by colour alone.

#### Scenario: A submitted report header

- **WHEN** a lead opens an overview of a submitted report
- **THEN** the header shows Submitted and the submission date once
- **AND** it shows the read-only suffix and no separate visible read-only paragraph
- **AND** the deadline line is absent
- **AND** the reason editing is unavailable is still available to assistive technology

#### Scenario: A published report header

- **WHEN** a lead opens an overview of a published period
- **THEN** the header shows Published and the publication date
- **AND** the deadline line is absent
- **AND** a reopened draft does not claim to be published

#### Scenario: A submission date near midnight UTC

- **WHEN** a section is submitted at 23:30 UTC and the organization is on Moscow time
- **THEN** the submission date is shown on the organization's calendar day with the same date
  formatting as the deadline

### Requirement: Lead report header shows the deadline and time left

The lead report header MUST show the deadline and the time remaining, using the organization's time
zone and existing organization-time formatting. After the deadline it MUST say that the deadline has
passed with the deadline date. The text MUST carry the meaning without relying on colour. The deadline
line MUST appear only for a draft or a returned section and MUST come from period data the lead screen
already loads; when the selected week has no deadline in that data, no deadline line is shown.

#### Scenario: The deadline is ahead

- **WHEN** the selected period has a deadline in the future and the section is a draft or returned
- **THEN** the header shows the deadline with weekday, date, time and zone
- **AND** it shows how many days are left

#### Scenario: The deadline has passed

- **WHEN** the selected period's deadline is in the past
- **THEN** the header says the deadline has passed and names its date

#### Scenario: The loaded week has no deadline

- **WHEN** a lead views a week whose loaded period data has no deadline
- **THEN** the header shows no deadline line

#### Scenario: A reopen was requested

- **WHEN** the section has a pending reopen request
- **THEN** the state line adds that a reopen was requested
- **AND** no second reopen-requested status pill repeats it

### Requirement: Lead overview legend is collapsed under a named button

The stage legend above the overview weeks MUST be collapsed by default behind a button with a clear
name. Activating it MUST reveal the legend; stage icons MUST keep their accessible stage names.

#### Scenario: A lead opens the overview

- **WHEN** the overview renders
- **THEN** the stage legend is not expanded by default and its button states the expanded state
- **AND** expanding it shows every stage icon with its name

### Requirement: Lead overview keeps the first record in the first viewport

The overview MUST remove the repeated overview heading and excess top spacing so the first record is
visible without scrolling at 1440×900 and 390×844. The unit group MUST use a level-three heading, each
reporting-unit name a level-four heading, and the collapse control MUST follow the name in DOM order so
Tab order matches the visible order without `order-last`.

#### Scenario: The overview opens on desktop or phone

- **WHEN** a lead opens the overview at 1440×900 or 390×844
- **THEN** the first record is in the first viewport
- **AND** there is no second visible overview heading

#### Scenario: A keyboard user moves through a unit

- **WHEN** the lead tabs through a reporting unit header
- **THEN** focus reaches the unit name before its collapse control
- **AND** the group heading is level three and the unit name is level four

### Requirement: Lead guided step cards share one height

On a desktop screen all three guided step cards MUST have the same height, and
each step badge MUST stay to the right of its text when there is room instead
of wrapping the card taller.

#### Scenario: The lead views the step cards on a desktop

- **WHEN** the three guided step cards render side by side on a desktop screen
- **THEN** all three cards have the same height
- **AND** each badge sits to the right of its text when there is room
