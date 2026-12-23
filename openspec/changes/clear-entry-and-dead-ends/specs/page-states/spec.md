## ADDED Requirements

### Requirement: A page without its content names the next action

A missing page, a page closed to the role, a missing report, an absent period, a failed first load of a page
and a sign-in error MUST share one layout: a level-one heading, one sentence and an action. A failed load
MUST be announced as an alert and MUST offer a retry. The other states MUST NOT be announced as errors.

#### Scenario: A report link leads nowhere

- **WHEN** a Reporter opens a link to a report that does not exist or to a week that has not opened
- **THEN** the page says that the report is not found and names both causes
- **AND** it links to the current report and to the report history
- **AND** it shows no request code and no notification

#### Scenario: No period is open

- **WHEN** an Admin opens a report page and no period is open
- **THEN** the page links to the list of periods in Admin
- **AND** every other role reads that an Admin opens the week

### Requirement: Sign-in explains itself and returns to the requested page

When a request is refused because the session has ended, the sign-in page MUST say so. After sign-in,
including one through the identity provider, the reader MUST get the page they asked for. The remembered
address MUST stay within the application origin and MUST be used once. When the session check fails, the
sign-in button MUST stay available next to a repeat of the check.

#### Scenario: The session ends on an open report

- **WHEN** the session ends while a report is open and the reader signs in through the identity provider
- **THEN** the sign-in page says that the session has ended
- **AND** the same report opens after sign-in

#### Scenario: The remembered address points outside

- **WHEN** the remembered address resolves to another origin
- **THEN** the home page of the role opens

### Requirement: Admin shows the steps of the first launch

While a reporting group, an active Reporter, a product or a period is missing, the catalog sections of Admin
MUST list these four steps in this order, mark the completed ones, point out the first open one and link each
to its section. The list MUST disappear when all four exist.

#### Scenario: An empty installation

- **WHEN** an Admin opens Admin and only a reporting group exists
- **THEN** the group step is marked as done and adding people is the current step
