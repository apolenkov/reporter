## ADDED Requirements

### Requirement: Expanded reporting units show their entire timeline

A Lead MUST see all rows of an expanded product or activity, including unanswered plans. Every desktop column MUST retain its week heading while the grid scrolls. A gap between records MUST remain visually empty and expose the week-specific empty description to screen readers. These presentation rules supersede the two-row preview and visible dash of the earlier quick-entry layout. The wide product header MUST group the status, record counts and creation action on one line when space permits.

#### Scenario: A product has five timeline rows

- **WHEN** its unit is expanded
- **THEN** all five rows are visible without another disclosure and the three week columns stay aligned
- **AND** collapsing the unit removes its body from keyboard navigation

#### Scenario: A Lead works through last week's plans

- **WHEN** three plans have one answered outcome
- **THEN** the progress strip shows one of three answered and links to the first of the two remaining plans
- **AND** each answer applies to a single plan

### Requirement: Make editing visible before interaction

An editable unit MUST be a distinct card on a muted canvas with a separate header and a muted read-only previous week. An editable record MUST show a dotted text cue and pencil at rest on desktop and touch. Hover MUST add a highlight and Edit. An empty entry MUST show a bordered input and plus sign. Unanswered prior plans MUST show the five individual verdicts beside the question. Unit creation MUST remain discoverable while editing is temporarily unavailable and MUST respect read-only permissions.

#### Scenario: A Lead scans a week on a phone

- **WHEN** the Lead opens an editable week
- **THEN** they can distinguish read-only history from editable items and locate the input without hovering
- **AND** each pending plan offers Done, In progress, Next week, Paused and Won't do

### Requirement: Keep reporting controls compact

The overview MUST name its four steps and keep chat, view and filter controls in View options. Week and stage labels MUST use This week and Stage. The detailed entry form MUST use Save. The bottom record summary MUST link to individual records in their units while creation stays with the parent. Risk and decision capture MUST use application-styled 44 px choices and a primary save action.

#### Scenario: A Lead looks for a risk or a different report view

- **WHEN** a record is listed in the summary
- **THEN** its link reveals the record at its reporting unit
- **AND** secondary viewing controls are accessible through View options
