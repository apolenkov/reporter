# admin-action-log-details Specification

## Purpose

Administrators can search the full Action Log on the server, inspect safe metadata and page through results in a stable order.

## Requirements

### Requirement: The Action Log exposes only the durable audit allowlist

The `admin.actionLog.list` tRPC procedure and the `/admin` Action Log tab MUST
remain admin-only and read-only. Each returned event MUST contain only the
durable `UserActionLog` allowlist: event id, timestamp, actor user id, actor
role, procedure, target id, success/fail status, sanitized failure reason, IP,
correlation id, and duration. The procedure MUST NOT return raw mutation input,
request or response bodies, before/after objects, or fields outside that
allowlist.

#### Scenario: An admin reads one action-log page

- **WHEN** an authenticated admin queries `admin.actionLog.list`
- **THEN** the response contains a bounded cursor page of allowlisted audit
  events
- **AND** every event contains no property outside the durable allowlist

#### Scenario: A non-admin attempts to read the Action Log

- **WHEN** a lead, head, or viewer calls `admin.actionLog.list`
- **THEN** the canonical role middleware rejects the request as forbidden
- **AND** no audit events are returned

### Requirement: Raw user and transport content never enters the durable event

Mutation auditing MAY inspect decoded input only to derive allowlisted target
identifiers, but the `UserActionLog` write and `admin.actionLog.list` response
MUST NOT retain or expose report or section text, item/risk/decision text,
review comments, user profile values, or external integration content and
identifiers,
authentication material, tokens, cookies, headers, or arbitrary request and
response bodies. A failure reason MUST be a bounded safe classification and
MUST NOT echo raw input or internal database metadata.
Successful events MUST expose a null reason. Failed events MUST expose only a
canonical tRPC failure code. Rows with a non-canonical failure reason MUST be
rejected at the response boundary rather than normalized or exposed.

#### Scenario: A mutation succeeds with sensitive-looking input

- **WHEN** an audited mutation receives representative report text, review
  text, profile values, or integration content and succeeds
- **THEN** its durable event contains only the resolved target identifiers and
  the allowlisted audit metadata
- **AND** none of the input values appears in the persisted row or list response

#### Scenario: A mutation failure references raw or internal values

- **WHEN** an audited mutation fails after receiving raw user content or an
  internal error containing database metadata
- **THEN** the durable failure reason contains only the bounded safe
  classification
- **AND** neither the raw input nor internal database metadata appears in the
  audit stream, durable row, or Action Log response

### Requirement: Each row has an accessible safe-detail disclosure

The `/admin` Action Log table MUST provide a keyboard-operable disclosure for
each row. Its collapsed control MUST expose an accessible name and expanded
state. The expanded content MUST show the full untruncated values of the
allowlisted event fields, and MUST provide a copy action that copies a
deterministic object containing exactly those fields. Copy success or failure
MUST be announced without moving focus or collapsing the row.

#### Scenario: An admin expands and copies one event

- **WHEN** the admin activates a collapsed event-detail control by keyboard or
  pointer
- **THEN** the control reports the expanded state and reveals the full
  allowlisted values associated with that table row
- **AND** activating Copy places only the deterministic allowlisted event object
  on the clipboard and exposes an accessible result message

#### Scenario: The admin collapses an expanded event

- **WHEN** the admin activates the expanded event-detail control again
- **THEN** the detail region is removed from the accessibility tree
- **AND** focus remains on the owning control

### Requirement: Action Log pagination is stable and demonstrable

`admin.actionLog.list` MUST return events newest first using a stable composite
cursor order, with a default UI page size of 20. Deterministic seed data MUST
contain more than 20 visible events so the `Load more` transition can be
executed and verified without production data.

#### Scenario: More than one page of real events exists

- **WHEN** the first 20-event page is displayed and a further real event exists
- **THEN** `Load more` is available
- **AND** loading the next page adds the remaining events without a duplicate or
  omission

### Requirement: Displayed procedure labels preserve every action segment

The Action Log MUST display known procedures from the ru and en label
dictionaries instead of raw tRPC paths. An unknown procedure MUST show a
generic localized label. The raw procedure MUST remain available in the row
title, details, copy output, and server search. The raw target id MUST NOT be
shown as a second line in the main row; it stays in details and copy output. For user save, delete, deactivate and activate actions, the main row and card MUST show the target user name from the already loaded directory if available, or a localized unavailable-name label only if a loaded directory has no matching name. The actor is labeled in the table heading and on each card. Report actions use the target period from the loaded snapshot, showing its localized week label and date range with year, dates alone if blank, or an unavailable message if missing. Saving or submitting a section MUST NOT interpret a section ID as a report ID. Until each source loads its target line is omitted. No other target type may be inferred from the user directory and no extra query may be issued.

#### Scenario: Known procedure is displayed in Russian

- **WHEN** a loaded row contains `admin.saveUser` and the interface locale is
  Russian
- **THEN** the main row shows the Russian label for that operation
- **AND** the raw procedure remains available in Details

#### Scenario: Two nested procedures share context but differ in action

- **WHEN** loaded rows contain `admin.aiProvider.activate` and
  `admin.aiProvider.discard`
- **THEN** both labels come from their own dictionary entries and differ in action

#### Scenario: Existing two-segment procedure is displayed

- **WHEN** a row contains `admin.saveUser` and the interface locale is English
- **THEN** its label comes from the English dictionary entry
- **AND** the raw procedure remains in Details

#### Scenario: Unknown procedure is displayed

- **WHEN** a row contains a procedure that is absent from the dictionary
- **THEN** the main row shows a generic localized label
- **AND** the raw procedure remains available in Details

#### Scenario: Row has a target id

- **WHEN** a row has a non-null target id
- **THEN** the main row does not show the raw target id as a second line
- **AND** Details still show the full target id

### Requirement: Displayed status labels match the durable status contract

The Action Log status formatter MUST accept the durable event status union
`success | fail`. It MUST display `success` as `OK` and `fail` as `Error`
without maintaining aliases outside the event contract.

#### Scenario: A durable event status is displayed

- **WHEN** an Action Log row has status `success` or `fail`
- **THEN** its status label is respectively `OK` or `Error`

### Requirement: Action Log remains readable at narrow widths

Below 40 rem the Actions surface at `/admin?tab=actions` MUST render each event
as a card with the timestamp and status in the first line and the operation and
actor below. The whole card MUST open and close its details. The surface MUST
NOT use horizontal scrolling or show a horizontal-scroll hint. Every event's
timestamp, actor, procedure, result and detail disclosure MUST remain readable
at 320 CSS pixels without document-level horizontal overflow. Names MUST NOT
replace actor IDs in durable events, raw details, or copy output. The narrow
threshold MUST be expressed in rem with the `matchMedia` query.

#### Scenario: An Admin inspects a narrow event list

- **WHEN** an Admin opens Actions at 320 CSS pixels
- **THEN** each event is a card with time and status first and operation and actor below
- **AND** expanding the card exposes every full allowlisted value
- **AND** no horizontal scroll or scroll hint is present

#### Scenario: An Admin inspects a mobile event

- **WHEN** an Admin opens Actions at 375 CSS pixels
- **THEN** event identity, procedure, result, and its safe-detail control remain readable and reachable
- **AND** expanding details still exposes every full allowlisted value

#### Scenario: An actor name is already available

- **WHEN** an already loaded Admin snapshot contains the event actor's exact user ID
- **THEN** the card may show that user's existing display name
- **AND** the event UUID remains available in details and copy output

#### Scenario: Actions opens without a user snapshot

- **WHEN** direct Actions navigation has no matching already loaded user name
- **THEN** the card uses the localized unknown-actor label without fetching names
- **AND** the actor identifier remains available in details and copy output

### Requirement: Action Log search covers the whole history on the server

`admin.actionLog.list` MUST accept optional `query` (trimmed, at most 100
characters), `failedOnly` and operation-code inputs. `query` MUST match the
operation, actor id, correlation id, a matching actor name case-insensitively,
or one of the supplied operation codes. The server MUST resolve matching user
names itself with a case-insensitive search limited to a fixed number of users,
and MUST add their ids to the Prisma condition. `failedOnly` MUST restrict rows
to failed events. The Prisma query MUST build these conditions with Prisma
filter operators, without raw SQL, and MUST combine them with the existing
cursor pagination, newest-first order and allowlisted response fields. Admin-only
access MUST remain unchanged.

#### Scenario: An admin searches the whole log

- **WHEN** an admin calls `admin.actionLog.list` with `query` matching an older
  event outside the first loaded page
- **THEN** the response contains that event
- **AND** rows outside the match are not returned

#### Scenario: An admin searches by the actor's name

- **WHEN** the admin types a person's name or part of it in the Action Log search
- **THEN** the server looks up matching users by name case-insensitively up to
  its fixed limit
- **AND** rows performed by those users are returned

#### Scenario: An admin searches by the visible operation label

- **WHEN** the admin types text that matches a localized operation label rather
  than its code
- **THEN** the web client sends the codes whose labels match the input
- **AND** the server returns the rows with those operation codes

#### Scenario: An admin requests failed events only

- **WHEN** an admin calls `admin.actionLog.list` with `failedOnly: true`
- **THEN** the response contains only failed events
- **AND** the cursor still pages through the filtered set without duplicates

#### Scenario: The query is too long

- **WHEN** a caller sends a query longer than 100 characters
- **THEN** the input is rejected as a bad request before the repository runs

#### Scenario: A non-admin calls the filtered list

- **WHEN** a lead, head or viewer calls `admin.actionLog.list` with a filter
- **THEN** the canonical admin middleware rejects the request

### Requirement: Action Log search and failure filter live in the page address

The Actions tab MUST keep the search text and the failure-only toggle in the
page address so the link can be shared. Changing either MUST reset the cursor
and query the server with the active filters. Search input MUST accept at most
100 characters and MUST wait 300 ms after the last keystroke before updating
the address and querying the server. While the next search loads, the previous
rows MUST stay on screen and open details MUST remain open. When the address
changes to a location without the filter parameters, the filters MUST reset to
the empty state. The empty state for an active search or filter MUST differ
from an empty log and MUST offer a reset action that clears both filters.

#### Scenario: The admin reloads a shared filtered link

- **WHEN** the URL carries a search query or the failure-only flag
- **THEN** the tab opens with the matching controls set and queries the server
- **AND** the response rows match those controls

#### Scenario: The admin types a search

- **WHEN** the admin types into the search field
- **THEN** no request is sent until 300 ms pass after the last keystroke
- **AND** the previous rows and any opened details stay visible while the next
  result loads

#### Scenario: The address changes without filter parameters

- **WHEN** the address changes to a location without the filter parameters
- **THEN** the search field is cleared and the failure-only toggle returns to off

#### Scenario: Nothing matches the active filters

- **WHEN** the filtered list is empty while a query or the failure-only flag is set
- **THEN** the tab shows a no-match state with a reset action
- **AND** the reset clears the search and the failure toggle

#### Scenario: The log has no rows at all

- **WHEN** the list is empty without any search or filter
- **THEN** the tab shows the empty-log state without a reset action

### Requirement: Action Log table uses the shared table and keeps columns aligned

The Action Log table MUST use the shared `Table` primitives from `packages/ui`.
The number of header cells MUST equal the number of data cells in every row at
any width, and medium widths (640–900 px) MUST NOT clip table content. The
shared table provides horizontal scrolling when the columns do not fit instead
of hiding columns in the body only.

#### Scenario: An admin views the table at a medium width

- **WHEN** the Actions tab shows the table at 640–900 px
- **THEN** every header has a matching data cell
- **AND** the table content is reachable without being clipped

#### Scenario: The admin expands the details

- **WHEN** an admin expands a row's details
- **THEN** the details row spans the same number of columns as the header

### Requirement: Action Log failure reasons are shown in plain language

The Action Log MUST display failure reasons from the ru and en dictionaries
instead of canonical tRPC codes. An unknown code MUST show a generic localized
label. The raw code MUST remain available in Details and copy output.

#### Scenario: A failed event is displayed

- **WHEN** a row has a known canonical failure reason
- **THEN** the main row shows the localized explanation
- **AND** Details still show the raw reason code

### Requirement: Action Log operation dictionary matches router mutations

The operation label dictionary MUST contain exactly the mutating procedures of
the API routers: every missing mutation gets a localized label and codes with no
router procedure are removed from the dictionary and the ru/en label entries.
A test MUST compare the dictionary keys with the router type without a new
script.

#### Scenario: A new mutation is added to a router

- **WHEN** a mutating procedure exists in the router type but has no label entry
- **THEN** the type-level dictionary test fails until a label is added

#### Scenario: A removed mutation is no longer in the routers

- **WHEN** the dictionary has a code that is not a router mutation
- **THEN** the type-level dictionary test fails until the stale code is removed

### Requirement: Action Log timestamps use the organization time zone

Action Log timestamps in the table, cards and details MUST be formatted through
the shared organization-time formatter using the organization time zone hydrated
into the session, including the zone label and the year when the moment is not
in the current year in that zone. The raw ISO timestamp MUST remain in details.
Formatting MUST NOT depend on the browser's time zone or on the settings read.

#### Scenario: An event near midnight in another host time zone

- **WHEN** an event falls on a different day in UTC than in the organization's time zone
- **THEN** the Action Log shows the organization's day and time with the zone label
- **AND** an event from an earlier year shows its year
- **AND** Details still contain the raw ISO timestamp

### Requirement: Request code appears only in event details

The Action Log table MUST NOT render a request-code column or header. The
request code MUST be available in the row's Details with a copy action; copying
it MUST copy the full code and announce success or failure. A row's details
cell MUST span the full number of remaining columns, and the loading skeleton
MUST mirror that column count. Searching by request code MUST still match rows
on the server.

#### Scenario: An admin views the Action Log table

- **WHEN** the Action Log table renders rows
- **THEN** its header has five columns and every row has five cells
- **AND** the main row does not show the request code

#### Scenario: An admin copies the request code from details

- **WHEN** the admin expands Details on an event
- **THEN** the request code is shown in Details with a copy control
- **AND** activating the control copies the full code and announces copied or failure

#### Scenario: An admin searches by request code

- **WHEN** the admin types a request code in the search field
- **THEN** the server query still matches the event with that request code

### Requirement: Action Log names its table for screen readers

The desktop Action Log data table MUST render a visually hidden caption that
names the table for assistive technology.

#### Scenario: An admin reads the Action Log with a screen reader

- **WHEN** the Action Log table is rendered
- **THEN** the table has a caption available to assistive technology
- **AND** the caption is visually hidden
