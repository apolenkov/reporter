## ADDED Requirements

### Requirement: The head dashboard puts the review queue first on a phone

Below the `md` breakpoint the Head dashboard MUST show the Review queue before
the KPI cards, changing only CSS `order` and keeping the markup order unchanged.
Below the `sm` breakpoint a queue row's primary action (Review, Open, Remind or
another primary control) MUST span the full available width, with the Details
disclosure on its own full-width line below it. From `md` up the layout stays
unchanged.

#### Scenario: The head opens the dashboard on a phone

- **WHEN** the dashboard renders below the `md` breakpoint
- **THEN** the Review queue appears before the KPI cards
- **AND** the markup order of the panels is unchanged

#### Scenario: A queue row renders below the small breakpoint

- **WHEN** a queue row renders below `sm`
- **THEN** its primary action takes the full width
- **AND** its Details disclosure sits on a separate full-width line below the primary action

#### Scenario: The dashboard renders from the medium breakpoint up

- **WHEN** the dashboard renders at `md` or wider
- **THEN** the KPI cards stay above the Review queue
- **AND** row actions keep their previous layout
