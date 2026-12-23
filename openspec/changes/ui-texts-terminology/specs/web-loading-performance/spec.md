## MODIFIED Requirements

### Requirement: Admin parent queries run only for consuming tabs

`AdminPanel` MUST enable the admin snapshot and settings queries only when the active tab consumes their data and MUST leave self-contained tabs free of those parent requests.

#### Scenario: A self-contained admin tab opens

- **WHEN** the active tab is Periods, Reopen requests, Jobs, or Actions
- **THEN** its own surface renders and the parent snapshot/settings query functions are not executed unless that tab is explicitly documented as a consumer

#### Scenario: Reminders opens

- **WHEN** the Reminders tab needs snapshot policy data and the settings timezone
- **THEN** both required queries are enabled
- **AND** the tab shows a local loading/error state until each required input is ready

### Requirement: Dashboard panels become ready independently

The head dashboard MUST render its page shell immediately and MUST let each panel render ready data, a local skeleton, or a local recoverable error based only on the queries that panel requires; one pending or failed root query MUST NOT hide ready sibling panels.

#### Scenario: Weekly report is ready before review dashboard

- **WHEN** `weeklyReport.get` resolves while `review.dashboard` remains pending
- **THEN** the weekly-backed Review queue, KPI and escalation panels can render
- **AND** pending review-specific information is identified locally without hiding those ready panels

#### Scenario: One dashboard query fails

- **WHEN** one root dashboard query fails and the other succeeds
- **THEN** the failed panels show scoped error/retry UI
- **AND** panels backed by the successful query remain visible

#### Scenario: No active period exists

- **WHEN** `weeklyReport.get` resolves with `no-period`
- **THEN** the dashboard shows the canonical no-active-period state
- **AND** it does not wait indefinitely for unrelated panel data
