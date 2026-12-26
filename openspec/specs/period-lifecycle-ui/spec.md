# period-lifecycle-ui Specification

## Purpose

Define the UI invariants for period lifecycle actions (publish and reopen)
available to head and admin roles. Ensures that leads and viewers never
see mutating controls, that reopen requires explicit confirmation, and that
the period status displayed in the UI matches the canonical enum value in
the database.

The companion `periodStatus` values are `"open"`, `"published"`, and
`"reopened"`; the canonical `periodState` is a separate field (see
[period-dual-state](../period-dual-state/spec.md)). A "locked" period in UI
language maps to `periodState: "published"` with `periodStatus: "published"`.
After a successful reopen, `periodState` returns to `"open"` while
`periodStatus` becomes `"reopened"`.

Consumer surfaces: `period.reopen` tRPC mutation in
`apps/api/src/infrastructure/trpc/trpc/trpc.router.ts` (enforced via
`headProcedure`, which is `buildRoleMiddleware(["head", "admin"])` — both
roles are already covered), `PublishLockButton` component in
`apps/web/src/features/period/ui/periods-tab/publish-lock-button.tsx`.

## Requirements

### Requirement: Published Periods Expose a Reopen Action to Head and Admin

Period cards and period-detail views MUST render a "Reopen" action button
on periods whose companion `periodStatus` is `published` when the viewer is a
head or admin and the report is not archived. The action
MUST NOT appear on periods whose `periodStatus` is `open`, MUST NOT appear on an
archived report (the server refuses to reopen it; Restore is the way back), and
MUST NOT appear for leads or viewers.

#### Scenario: Head views a published period

- **WHEN** a head opens the period list and looks at a period whose
  `periodStatus` is `published`
- **THEN** the period card renders a visible "Reopen" button
- **AND** the button is enabled and clickable

#### Scenario: Admin views a published period

- **WHEN** an admin opens the period list and looks at a period whose
  `periodStatus` is `published`
- **THEN** the period card renders a visible "Reopen" button
- **AND** the button is enabled and clickable

#### Scenario: Head views an open period

- **WHEN** a head opens the period list and looks at a period whose
  `periodStatus` is `open`
- **THEN** no "Reopen" button is rendered on that period card

#### Scenario: Lead views a published period

- **WHEN** a lead opens the period list and looks at a period whose
  `periodStatus` is `published`
- **THEN** no "Reopen" button is rendered (lead is not authorized to reopen)

#### Scenario: Head views an archived published report

- **WHEN** a head opens a published report that is archived
- **THEN** no "Reopen" button is rendered
- **AND** the "Restore" action remains available

### Requirement: Reopen Action Requires Confirmation

Clicking the "Reopen" button MUST open a confirmation dialog that
explains the consequence ("Leads will regain edit access"). The dialog MUST
state that submitted sections return to draft and must be submitted again, and
MUST NOT claim that the reopen can be reversed. The reopen
mutation MUST fire only after explicit confirmation; the user MUST be
able to cancel without side effects.

#### Scenario: User confirms the reopen

- **WHEN** the user clicks "Reopen" and confirms in the dialog
- **THEN** the reopen mutation fires
- **AND** on success a toast displays "Period reopened"
- **AND** the period list refetches; the period's `periodState` transitions to
  `open` and its `periodStatus` becomes `reopened`

#### Scenario: User cancels the confirmation

- **WHEN** the user clicks "Reopen" and dismisses the dialog
- **THEN** no mutation fires
- **AND** the period remains with `periodStatus: "published"` and
  `periodState: "published"`

#### Scenario: The dialog makes no reversal promise

- **WHEN** a head or admin opens the reopen confirmation
- **THEN** it says that earlier submissions are not restored and leads must submit again
- **AND** it does not say that the action can be reversed later

### Requirement: Publish Now Requires Confirmation

Clicking "Publish now" on an open period in the Admin Periods list MUST open the
same publish confirmation as the report page. It MUST name the period and its
date range and state that the period is published immediately and Leads
lose edit access. The publish mutation MUST fire only after explicit
confirmation, exactly once per confirmation; the user MUST be able to cancel
without side effects. While the request is pending the dialog MUST NOT be
dismissible and MUST NOT accept a second confirmation.

#### Scenario: User confirms the publish

- **WHEN** the user clicks "Publish now" and confirms in the dialog
- **THEN** the publish mutation fires once for that period
- **AND** on success a toast displays "Period published" and the dialog closes

#### Scenario: User cancels the confirmation

- **WHEN** the user clicks "Publish now" and dismisses the dialog
- **THEN** no mutation fires and the period stays open

### Requirement: Period Navigation Separates Selection From Current Identity

Period navigation MUST label Current only for the report id returned by the
actual active-period read. Opening another report by URL or selecting it in the
navigator MUST change the addressed selection without changing which report is
Current. A displayed report whose canonical `periodState` is `scheduled` MUST
be labelled Scheduled. The client MUST use the server-provided lifecycle state
and MUST NOT infer scheduling state from its clock.

#### Scenario: A future scheduled report is addressed directly

- **GIVEN** an open active report and a different report whose canonical
  `periodState` is `scheduled`
- **WHEN** the scheduled report is opened by its report id
- **THEN** only the active report is labelled Current
- **AND** the addressed report is selected and labelled Scheduled

#### Scenario: Selecting history preserves lifecycle labels and neighbours

- **GIVEN** current, published, archived and scheduled entries in the navigator
- **WHEN** the user selects a different entry or moves with Previous and Next
- **THEN** selection and the neighbouring targets follow the addressed entry
- **AND** Current, Scheduled and Archived labels remain derived from their own
  identity and lifecycle facts

### Requirement: Successful Period Mutations Refresh Period Projections

After a successful publish, reopen, archive, restore, manual create, manual update
or delete action, the client SHALL invalidate report dashboards, current report
and lead-form reads including status overview and open-work history, personal
and compiled history, period lists and the admin
snapshot. Invalidation SHALL cover every cached input variant of these reads.
Period-only changes SHALL NOT invalidate organization or settings queries.

#### Scenario: A report changes lifecycle state while history is cached

- **WHEN** a period mutation succeeds with active and archived history variants cached
- **THEN** both personal and compiled history variants become stale
- **AND** active observers refetch the changed data

#### Scenario: A period changes while period lists are cached

- **WHEN** a period mutation succeeds with multiple period-list states cached
- **THEN** every period-list state and the admin snapshot become stale
- **AND** unrelated organization and settings queries remain fresh

#### Scenario: A period mutation fails

- **WHEN** a period mutation fails
- **THEN** its success refresh and success callback do not execute

### Requirement: The admin period archive is paginated with a continuation cursor

`admin.listPeriodsByState` SHALL accept an optional `limit` (1–200, default 50)
and an optional `cursor`, and SHALL return `periods` plus `nextCursor`. Rows
SHALL be ordered by `periodStart` descending, then `id` descending. The cursor
SHALL identify the last returned row by `{periodStart, id}`. The next page SHALL
contain only rows strictly after that row in this order. `nextCursor` SHALL be
null when the page holds fewer than `limit` rows. Every archived period SHALL
remain reachable by following `nextCursor`. The Periods tab archive section
SHALL load further pages on request and SHALL keep rows already loaded when a
next-page load fails.

#### Scenario: Archived periods beyond the first page stay reachable

- **GIVEN** 51 archived periods
- **WHEN** an admin lists the archive bucket without a cursor
- **THEN** the 50 newest periods are returned with a `nextCursor`
- **AND** listing with that cursor returns the oldest period and a null
  `nextCursor`

#### Scenario: An unarchived period does not shift later pages

- **GIVEN** an admin has loaded the first archive page
- **WHEN** a period on that page is unarchived
- **THEN** listing with the earlier `nextCursor` still starts after the last row
  of the first page and skips no remaining archived period

#### Scenario: The archive section loads more on request

- **GIVEN** the archive section is open and the first page has a `nextCursor`
- **WHEN** the admin activates "Load more"
- **THEN** the next page's periods are shown after the loaded ones

#### Scenario: The limit is bounded

- **WHEN** an admin requests a `limit` above 200
- **THEN** the request is rejected by input validation

### Requirement: Deadlines use the organization's clock

Every surface that shows a report deadline or a reminder send time MUST show it in
the organization's default time zone with weekday, day, month, time and the name
of the zone. The period dialog MUST take the deadline on the same clock, name the
zone in the field label and submit the UTC moment. The deadline's calendar day on
that clock MUST lie within the period's first and last day.

#### Scenario: The admin's browser is in another zone

- **GIVEN** the organization's zone is Europe/Moscow
- **WHEN** an admin whose browser runs in another zone enters 18:00 on December 25
- **THEN** the submitted moment is 15:00 UTC on December 25
- **AND** the list shows Friday, December 25, 18:00 with the Moscow zone named

#### Scenario: The deadline is past the organization's midnight

- **WHEN** a deadline is 21:30 UTC on December 31 and the organization is in Moscow
- **THEN** every surface shows 00:30 on January 1

### Requirement: The publish confirmation states publication readiness

Every publish entry point (the report page, the lead form header and the Admin
Periods list) MUST show the same confirmation content for the same report:
submitted sections out of expected ones, approved sections out of submitted
ones, pending section return requests, and unfinished records left out of the
publication. For a live report read by a head or admin, `weeklyReport.get` MUST
return `publicationReadiness` with the approved and pending-request totals
across every group, without names, texts or groups. The dialog MUST label the
counts as covering every group, because a head's own request queue covers only
their group. A section counts as approved
only while it is submitted, has an approval of its current version and has no
current changes request. Missing readiness data MUST be shown as unavailable,
never as zero. The confirm action MUST be unavailable while the counts load and
when no section is submitted. The Periods list MUST NOT enable it from counts
loaded by an earlier open, including while a failed load is repeated.

#### Scenario: A week with gaps is about to be published

- **GIVEN** 5 of 10 sections are submitted, none is approved and one return request is pending
- **WHEN** a head opens the confirmation on the report page or an admin opens it in the Periods list
- **THEN** both dialogs show 5 of 10 submitted, 0 of 5 approved and 1 return request
- **AND** the counts are labelled as covering every group
- **AND** the confirm action is labelled "Publish anyway"

#### Scenario: Everything is submitted and approved

- **GIVEN** every expected section is submitted and approved and no return request is pending
- **WHEN** the confirmation opens
- **THEN** it shows the complete totals without a warning
- **AND** the confirm action is labelled "Publish & lock"

#### Scenario: An approval of an older version does not count

- **GIVEN** a section was approved, returned to draft and submitted again
- **WHEN** `weeklyReport.get` computes readiness
- **THEN** that section is not counted as approved until its current version is approved

#### Scenario: Other roles do not receive readiness

- **WHEN** a lead or viewer reads `weeklyReport.get`
- **THEN** the response has no `publicationReadiness`

#### Scenario: Readiness cannot be loaded in the Periods list

- **WHEN** the report read fails after an admin opens the publish confirmation
- **THEN** the dialog says that the counts could not be loaded and offers to load them again
- **AND** no publish mutation can be sent from it

#### Scenario: The Periods list is offline

- **GIVEN** an admin opened and closed the confirmation, and then the connection was lost
- **WHEN** the admin opens the confirmation again
- **THEN** the dialog says that the counts could not be loaded
- **AND** the confirm action is unavailable

### Requirement: Period lifecycle confirmations wait for the server

Publish and reopen confirmations on every surface MUST follow the shared
confirmation outcome contract in `shared-confirm-delete-dialog`: they close only
after success, keep a failure inside with Retry, and say when they wait for a
connection.

#### Scenario: Publishing from the report page is refused

- **WHEN** a head confirms publishing and the server refuses
- **THEN** the dialog stays open with the reason and a Retry action
- **AND** the period is still shown as not published

#### Scenario: Reopening without a connection

- **GIVEN** the browser is offline
- **WHEN** a head confirms Reopen period
- **THEN** the dialog stays open and says that the action will run when the connection returns

### Requirement: Archiving a period requires confirmation

Archive on the Admin Periods list and on the report page MUST open the shared
confirmation dialog. It MUST name the period, say that the report leaves the
active lists and stays available in the archive, and say that it can be restored.
The archive mutation MUST fire only after confirmation. Archive controls MUST use
the neutral tone; the destructive tone is reserved for deletion. Restoring from
the archive needs no confirmation.

#### Scenario: An admin archives a period from the list

- **WHEN** an admin activates Archive on a published period
- **THEN** a confirmation names that period and no mutation has fired
- **AND** confirming fires the archive mutation once for that period

#### Scenario: A head archives the open report

- **WHEN** a head activates Archive on the report page and cancels
- **THEN** no mutation fires and focus returns to the Archive control

### Requirement: Admin period loads use shared loading and error states

The active periods list and the expanded archive list MUST show the shared
admin loading skeleton while their first data loads. When the active read or
the archive read fails before any rows are available, the section MUST show the
shared error block with a working Retry action that requests the failed read
again. A loaded archive that only fails to fetch its next page MUST keep its
rows and the existing page-failure notice.

#### Scenario: Active periods are loading

- **WHEN** the active periods read has not settled
- **THEN** the active section renders the shared table skeleton
- **AND** the skeleton is announced as a busy status

#### Scenario: Active periods fail to load

- **WHEN** the active periods read fails with no rows loaded
- **THEN** the active section renders the shared error block with a Retry action

#### Scenario: Active periods retry

- **GIVEN** the shared error block is shown for the active read
- **WHEN** the admin activates Retry
- **THEN** the active periods read is requested again

#### Scenario: The archive fails its first read

- **WHEN** the admin opens the archive and its read fails with no loaded pages
- **THEN** the archive renders the shared error block with a Retry action
- **AND** activating Retry requests the archive read again
