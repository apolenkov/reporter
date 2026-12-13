# reopen-request-history Specification

## Purpose

Define how reopen-request history, search, paging, focus and authorship behave. Filing and deciding requests live in reopen-requests.

## Requirements

### Requirement: Reopen-request history is completely and deterministically traversable

The reopen-request list MUST expose cursor pagination that makes every request
within the caller's existing role scope and status filter reachable, including
more than 100 historical rows. Rows MUST be ordered newest first by `createdAt`
and then by request `id`, both descending. A page cursor MUST identify that
compound position without requiring the cursor row to still exist. An exact
last page MUST return no next cursor.

Both the admin Reopen Requests tab and the head dashboard queue MUST offer Load
more when another page exists. A filter or search change MUST reset traversal.
Counts attached to a paged list MUST describe loaded rows rather than claim a
full total. The dashboard's actual pending total MUST continue to come from the
existing pending-count endpoint.

#### Scenario: More than 100 requests remain reachable

- **GIVEN** more than 100 requests match the caller's role scope and status filter
- **WHEN** the caller follows each returned cursor to the terminal page
- **THEN** every matching request is returned exactly once
- **AND** the terminal page has no next cursor

#### Scenario: Equal timestamps have stable order

- **GIVEN** several matching requests share the same creation timestamp
- **WHEN** a page boundary falls between those requests
- **THEN** descending request id breaks the tie
- **AND** following the compound cursor skips or duplicates none of them

#### Scenario: A cursor anchor is deleted

- **GIVEN** a page has returned a next cursor
- **AND** its anchor row is deleted before the next request
- **WHEN** the caller requests that next page
- **THEN** traversal continues below the cursor tuple without looking up the deleted row

### Requirement: Reopen-request search applies to the full scoped history

The reopen-request list MUST apply a trimmed, case-insensitive substring search
on the server before selecting a page. Search MUST match the current rendered
requester name or email, report week label, reason, or review note while
preserving the existing role scope and status filter.

#### Scenario: Search finds a row beyond the former cap

- **GIVEN** a matching request is older than the newest 100 scoped requests
- **WHEN** a head or admin searches for text from any supported rendered field
- **THEN** the matching request is included in the paginated search result

#### Scenario: Search cannot escape role scope or status

- **GIVEN** text matches requests both inside and outside the caller's group or selected status
- **WHEN** the caller searches for that text
- **THEN** only requests admitted by both the existing scope and status filter are returned

### Requirement: Later-page failures preserve reachable reopen-request rows

If a later reopen-request page fails, both UI surfaces MUST retain all rows from
earlier successful pages, identify that the loaded list is partial, and offer a
Retry action for the failed page. Retrying MUST append the recovered page rather
than replacing prior rows.

#### Scenario: Admin later-page request fails and recovers

- **GIVEN** the admin tab has loaded at least one page with another cursor
- **WHEN** Load more fails and the admin retries successfully
- **THEN** the prior rows remain visible throughout
- **AND** the recovered rows append to them

#### Scenario: Dashboard later-page request fails and recovers

- **GIVEN** the head dashboard queue has loaded at least one page with another cursor
- **WHEN** Load more fails and the head retries successfully
- **THEN** the prior rows remain visible throughout
- **AND** the recovered rows append to them

#### Scenario: Background refresh preserves response focus

- **WHEN** a background refresh fails while a response field holds focus
- **THEN** Retry remains reachable without taking focus; user-requested Load more failure retains its Retry autofocus

### Requirement: Dashboard response focus stays with the selected row

The dashboard reopen queue MUST move focus from a row's Respond action to that
row's response field when its inline form opens. Cancelling MUST close the form
without submitting a decision and return focus to the same row's remounted
Respond action. Focus handling MUST remain scoped to the selected row when
multiple requests are visible.

#### Scenario: keyboard opens a response form

- **WHEN** a keyboard user focuses a row's Respond action and presses Enter
- **THEN** that row's inline form opens
- **AND** its response field receives focus

#### Scenario: Cancel restores the selected row action

- **WHEN** a keyboard user cancels an open response form while multiple requests are visible
- **THEN** no decision mutation is requested
- **AND** the form closes
- **AND** focus returns to that same row's Respond action

### Requirement: Focus follows a removed reopen row only when it was lost there

When a decision removes the row or form that held keyboard focus, the queue MUST
hand focus to a stable, visible target: the queue container, or on the admin tab
the results region that also holds the empty state once the last request is
decided. Focus MUST move only when it was inside that container before the
removal; a refetch that drops a row while the user is elsewhere on the page MUST
leave focus untouched.

#### Scenario: Deciding the last request lands on the empty state

- **WHEN** an admin or head decides the only listed request from its form
- **THEN** focus lands on the visible results region showing the empty state,
  not on an empty invisible list

#### Scenario: A foreign refetch does not pull focus

- **GIVEN** focus was never inside the queue container
- **WHEN** a background refetch removes a row
- **THEN** focus is unchanged

### Requirement: Reopen decisions refresh dependent live report views

After a reopen decision settles on the dashboard or review/admin surface, the
client MUST refresh the request queue and count together with dependent live
report and review reads. An approved section MUST become visibly editable and
its dashboard row, valid actions, and submission total MUST reflect the server
state without a reload or navigation. A failed decision MUST retain the active
response note while refreshing potentially stale server state.

#### Scenario: Approval refreshes the dashboard report state

- **GIVEN** the dashboard shows a submitted section with a pending reopen request
- **WHEN** the head approves that request
- **THEN** the pending request leaves the queue
- **AND** the section's row and submission total reflect Draft without navigation
- **AND** actions requiring a submitted section are no longer offered for that row

#### Scenario: A failed decision refreshes state without discarding the note

- **GIVEN** a response note is being submitted from either reopen surface
- **WHEN** the decision request fails
- **THEN** the response note remains available for correction or retry
- **AND** dependent live report reads are refreshed alongside the request queue and count

### Requirement: Reopen decision history retains its author

The administrator user-deletion command (`AdminPrismaRepository.removeUser`) MUST return a conflict with deactivation guidance while any live ReopenRequest references that reviewer as its decision author. The author and reviewed request MUST remain unchanged. Deactivation (`AdminPrismaRepository.deactivateUser`) MUST preserve the decision author, review date and note. Reference-free users remain deletable under existing administrator protection.

#### Scenario: An approved or rejected request retains its author

- **GIVEN** an approved or rejected reopen request references a reviewer with no other deletion-blocking references
- **WHEN** an administrator requests hard deletion of that reviewer
- **THEN** deletion fails with a conflict directing the administrator to deactivate instead
- **AND** the user, request, review date and review note remain unchanged

#### Scenario: Deactivation preserves the reviewed request

- **GIVEN** a reopen request retains its decision author
- **WHEN** an administrator deactivates that reviewer
- **THEN** the user becomes inactive
- **AND** the request retains the same author, review date and review note

#### Scenario: A reference-free user can be deleted

- **GIVEN** a user has no reopen-author or other deletion-blocking references and existing administrator protection allows deletion
- **WHEN** an administrator requests hard deletion
- **THEN** only that user is deleted and unrelated decision history remains unchanged

### Requirement: Reopen author references remain valid during competing writes

Competing reopen-author reference writes and user deletion MUST NOT commit a live orphan or silently clear its author. A reference that commits first MUST retain its author and history. If deletion commits first, a later reference write MUST fail without creating an orphan. Existing reviewer-history protection remains unchanged.

#### Scenario: A reference commits before deletion

- **WHEN** a reopen-author reference is inserted and user deletion waits for that competing transaction
- **THEN** reference commit causes deletion to fail
- **AND** the reviewed request and user remain intact

#### Scenario: Deletion commits before a reference

- **WHEN** deletion locks a reference-free user and a competing reopen-author reference write waits
- **THEN** deletion commit causes the reference write to fail
- **AND** the deleted user remains absent and no orphan request is created

### Requirement: Existing absent reopen authors remain historical data

Existing ReopenRequest rows whose decision author is NULL MUST remain unchanged during the retention migration. The migration MUST NOT infer, reconstruct or assign an author. Their status, review date and note remain unchanged; the existing auto-close note classification remains authoritative.

#### Scenario: A legacy decision has no author

- **GIVEN** an existing approved or rejected request has a NULL decision author
- **WHEN** the author-retention migration is applied
- **THEN** its author remains NULL and its status, review date and review note are unchanged
- **AND** a human decision note still uses the existing rejection or approval presentation rather than a system auto-close label
