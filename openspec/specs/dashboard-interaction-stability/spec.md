# dashboard-interaction-stability Specification

## Purpose

Keep the desktop Dashboard queue stable while rows disclose details or transition from loading to settled content.

## Requirements

### Requirement: Dashboard queue actions do not shift during disclosure

At desktop width, every Dashboard queue row MUST reserve a stable track for its
primary action. Expanding or collapsing the row MUST NOT move the primary action,
while the disclosure arrow keeps its own `44px` track and only turns over.
The eligible overdue reminder uses the same summary track and MUST NOT be
duplicated when the row expands. The
expanded detail content MAY increase only the row height.

#### Scenario: Head expands and collapses a lead row

- **WHEN** the Head expands a queue row with its arrow and collapses it again
- **THEN** the primary action retains its exact horizontal coordinates
- **AND** the disclosure arrow keeps its position and size, and remains keyboard-focusable and linked to its detail region

### Requirement: Dashboard queue skeleton preserves loaded-row geometry

The Dashboard queue skeleton MUST reserve the same desktop action tracks, control height, and summary-row minimum height as the loaded queue.

#### Scenario: Dashboard data finishes loading

- **WHEN** queue skeleton rows are replaced by loaded lead rows
- **THEN** the queue frame and action tracks retain their geometry
- **AND** the transition does not shift adjacent controls because of label width

### Requirement: Dashboard queue action tiers are visually equivalent

At desktop width, Dashboard controls within the same action tier MUST use the
same outer height and alignment. Summary-row primary actions MUST sit in a
`6.5rem` track; the disclosure control MUST be a `44px` square with an arrow and
no visible text, named "Details for {name}" or "Less details for {name}". Expanded-row actions MUST each fill a `14rem` cell
sized to hold the longest Russian action label on one line, and use the shared
`44px` action height. Different labels, icons, pending copy, and disclosure
state MUST NOT resize an individual primary or expanded-row control. Below the
small breakpoint expanded-row actions fill the available width instead of
overflowing it.

#### Scenario: Head compares queue actions in one expanded row

- **WHEN** the Head expands a submitted lead row
- **THEN** `Review` stays in its summary-row track and the arrow in its own
- **AND** `Open`, `Request changes`, and `Revoke` use equal expanded-row cells
- **AND** the longest Russian action label stays on one line
- **AND** every visible queue action remains vertically centered on the same baseline

#### Scenario: An action changes its visible label

- **WHEN** a primary or expanded-row mutation changes its visible label
- **THEN** the control retains its exact outer width and height
- **AND** adjacent controls retain their coordinates

#### Scenario: The disclosure control is Russian

- **WHEN** the interface language is Russian
- **THEN** the arrow is named `Подробнее: {name}`, or `Скрыть подробности: {name}` when expanded, and shows no text

### Requirement: Role-gated alert actions show a placeholder while the session loads

While `auth.me` has not answered, a role-gated action in the Dashboard alert bar
MUST render a visible loading placeholder instead of nothing. After `auth.me`
settles the placeholder MUST be replaced by the action (allowed role) or by
nothing (other roles).

#### Scenario: Admin opens the Dashboard while auth.me is slow

- **GIVEN** the alert bar shows pending leads with no active reminder rule
- **WHEN** `auth.me` has not responded yet
- **THEN** a "Checking reminder settings…" status is visible where "Configure reminders" will appear
- **AND** when `auth.me` returns the admin role the status is replaced by the "Configure reminders" link

#### Scenario: Non-admin sees no leftover placeholder

- **WHEN** `auth.me` returns the head or lead role
- **THEN** neither the link nor the placeholder is rendered

### Requirement: Dashboard KPI skeleton preserves the loaded card grid

While the weekly dashboard panel is pending, the KPI loading placeholder SHALL use the same responsive three-card grid and card surface classes as the loaded KPI cards instead of a fixed-height block. It SHALL remain an announced loading status and keep three card slots at wide widths.

#### Scenario: Dashboard KPI cards load on a wide screen

- **WHEN** the pending KPI placeholder is replaced by loaded KPI cards at 1280 CSS pixels
- **THEN** the placeholder and the loaded cards use the same three-column grid and card surface
- **AND** no outer placeholder card shifts the grid

#### Scenario: Dashboard KPI cards load on a phone

- **WHEN** the pending KPI placeholder renders at 390 CSS pixels
- **THEN** it uses the same single-column grid as the loaded cards
