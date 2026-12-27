# report-week-states Specification

## Purpose

Keep week links honest before a week opens: a lead link to a scheduled,
not-yet-open week keeps the report-not-found state instead of looking like a
broken link.

## Requirements

### Requirement: A lead link to a scheduled week keeps the report-not-found state

When a lead opens `/reporter/report/[reportId]` for a week that has not opened yet, the page MUST keep the
report-not-found state. It MUST NOT invent a future-week state, because the server does not distinguish a
scheduled week from a missing report on this path; the proposal records this non-goal.

#### Scenario: A scheduled week is opened by its lead address

- **WHEN** a lead opens the address of a scheduled week that has no section yet
- **THEN** the page shows the report-not-found state with the current report and history links
- **AND** it shows no future-week opening date or state
