## ADDED Requirements

### Requirement: The head page MUST open with the week, the deadline and the next review

The head dashboard MUST show a heading with the week label and its dates, and under it the organization and
one deadline line. An overdue deadline MUST carry an icon, the word `Overdue` and the deadline moment, so
colour is not the only sign. When a lead waits for review, one main action MUST name the first such lead in
queue order and lead where that row's Review leads; otherwise there MUST be no main action. On a phone the
action MUST sit under the heading at full width.

#### Scenario: Two reports wait for review

- **WHEN** the queue holds two reviewable reports
- **THEN** the main action names the first of them and opens its review

#### Scenario: The deadline has passed

- **WHEN** the period is editable and its deadline is in the past
- **THEN** the deadline line reads `Overdue` with the moment

### Requirement: Each figure MUST lead to its own list

The page MUST show four figures: sent reports, blockers, risks and return requests. The sent figure MUST
filter the queue to those still awaited, blockers and risks MUST open the issue list, and returns MUST move
to the requests in the urgent card. A figure of zero MUST be calm text without a link. This applies instead
of the three-card requirements of `head-dashboard-clarity` and `head-surface-parity`, including the order
that put the queue above the figures on a phone: the order is the same at every width.

#### Scenario: Nothing is blocked

- **WHEN** no blocker is recorded
- **THEN** the blocker figure reads zero and is not a link

### Requirement: The urgent card MUST hold issues and return requests

The card MUST show the first three issues, blockers first, each with severity, product, reason, stage and
assignee, and one control that shows all of them in place through the page address. Below them each pending
return request MUST be one row with `Respond`, keeping the existing answer form, paging and focus rules.
With neither issues nor requests the card MUST NOT be shown; loading and failure MUST stay visible.

#### Scenario: A head answers a request

- **WHEN** the head activates `Respond` on a request row
- **THEN** the answer form opens under that row and focus moves into it

### Requirement: The queue MUST group rows by what is left to do

The queue MUST list, in this order and only when not empty: sent and not reviewed, reviewed, still in
progress, each under a heading with its count, keeping the queue order inside a group. A row MUST show the
name, freshness, the product status in words, attention notes, the record count, one primary action and an
arrow that opens the details with every other valid action. The bulk return to draft MUST sit in the queue's
"more" menu; Escape MUST close it and return focus to its button. The reminder for leads who have not
started MUST be a line inside the queue card.

#### Scenario: A row changes its group

- **WHEN** a report is approved while its row is open
- **THEN** the row moves to the reviewed group and keeps its open details

### Requirement: The quiet header MUST apply to the head dashboard

A head or an admin on the dashboard MUST see the single-row application header with search, language, theme
and sign out in its menu, and a plain page background. The development role control stays beside the menu.
The button that opens the menu MUST NOT take presses until the page script is ready. Other routes MUST look
as before.

#### Scenario: The menu is pressed too early

- **WHEN** a head presses the name before the page script is ready
- **THEN** the button is unavailable instead of losing the press, and it opens the menu once the script is ready

#### Scenario: A head opens the report

- **WHEN** a head leaves the dashboard for the report page
- **THEN** the application header is the previous one
