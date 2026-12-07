# admin-settings-ui Specification

## Purpose

Define Settings live policy fields and form-state/error behavior, including unsaved edits, pending saves and the validation of period, policy and timezone inputs. Admin navigation and responsive record access live in `admin-navigation-responsive`.

## Requirements

### Requirement: Settings updates never manufacture the singleton

The canonical init migration MUST remain the only owner of `AppSettings`
singleton creation. `admin.updateSettings` MUST apply a partial update to the
fixed `id='singleton'` row and MUST fail if that row is missing; it MUST NOT
upsert a replacement from Prisma defaults and an incomplete patch.

#### Scenario: settings singleton is missing during a partial update

- **WHEN** an admin submits a valid partial settings update while the canonical
  singleton row is absent
- **THEN** the update fails as a data-integrity error
- **AND** no new `AppSettings` row is created

### Requirement: Period Policy Form Exposes Only Live Fields, Described Honestly

The Settings → Periods form MUST expose only period-policy fields that have a
live consumer, and each field's help text MUST describe the field's actual
current behavior rather than claiming it is deferred when its consumer already
ships.

#### Scenario: Consumer-less fields are absent end-to-end

- **WHEN** the period-settings contract is inspected for `firstDayOfWeek`,
  `deadlineDayOfWeek`, `maxOpenPeriods`, and `requireAllSectionsToPublish`
- **THEN** those fields are absent from the Settings → Periods form, from the
  `admin.updateSettings` input payload, AND from the `admin.getSettings` read
  payload
- **AND** those fields are absent from the shared period-settings schema/type and from
  the `AppSettings` Prisma model
- **AND** canonical init creates the `AppSettings` singleton while demo seed
  updates it idempotently, so `prisma migrate reset` plus seed succeeds

#### Scenario: Each working field's copy matches its real behavior

- **WHEN** an admin reads the Settings → Periods form
- **THEN** no help string or banner claims a working field is deferred or
  persisted-only
- **AND** each of the eleven retained fields describes its real current effect:
  - `autoCreatePeriods` — the period-creator scheduler creates the next period
    when the schedule advances
  - `periodLengthDays` — the scheduler spans each created period this many days
  - `defaultDeadlineDays` — the scheduler sets the deadline this many days after
    period start
  - `workingDays` — feeds the deadline (business-date) calculation
  - `gracePeriodHours` — submissions within this many hours past the deadline are
    always accepted
  - `allowLateSubmissions` — governs ONLY whether submissions are accepted after
    the grace window (off → rejected after grace; on → still accepted)
  - `autoPublishAfterDeadline` — the hourly auto-publisher publishes any
    still-draft period once `deadline + grace` has passed; it reads this flag
    independently, with NO "requires Auto-create periods" dependency
  - `autoArchiveWeeksAfterPublish` — the auto-archiver archives a published period
    this many weeks after publish (0 = never)
  - `deadlineTime` — configured `HH:MM` in `defaultTimezone`, applied with
    minute precision by both manual creation and scheduled auto-creation
  - `allowReopenAfterPublish` — the reopen request-path gate rejects reopen when
    off
  - `reopenWindowHours` — the reopen gate rejects reopen beyond this many hours
    after publish

#### Scenario: Period-policy save affordance uses canonical language

- **WHEN** an admin saves the Settings → Periods form
- **THEN** the user-facing copy uses "Period policy" (per CONTEXT.md), not
  "Period settings": the button reads "Save Period Policy", its `aria-label` is
  "Save period policy", the inline success reads "Period policy saved", and the
  mutation toast label is "Period policy"

#### Scenario: Deadline time is cleared

- **WHEN** the administrator clears Deadline time
- **THEN** the form reports an inline linked HH:MM error, preserves the invalid edit without committing it, and blocks Save until a valid minute-precision time is entered

#### Scenario: Numeric help survives invalid input

- **WHEN** a numeric Period Policy field is valid or invalid
- **THEN** its business hint remains in its accessible description and an invalid value adds the linked error without replacing the hint

### Requirement: Settings Sub-Tab Forms Preserve Unsaved Edits and Report Revalidation Failures Distinctly

A Settings sub-tab form MUST NOT overwrite an in-progress edit when its
local draft state is reseeded from a server query: the reseed MUST run only
when the form is not currently dirty (no unsaved local changes since the
last seed or save). This applies to every draft-holding Settings sub-tab —
Identity, Notifications, Periods, and Reminders. After the settings mutation
itself succeeds and its post-save landing-page revalidation
(`/api/revalidate-org`) fails or throws, the UI MUST still report the
settings save as successful (the underlying data write already happened)
AND MUST surface a distinct revalidation-failure signal, so a stale
landing-page cache is never reported as a fully clean save.

#### Scenario: Background refetch does not clobber an in-progress edit

- **WHEN** an admin is mid-edit in the Settings → Identity short-name or
  full-name field, has not yet saved, and the underlying organization query
  refetches in the background (e.g. on window refocus)
- **THEN** the admin's unsaved input in the field is not overwritten by the
  refetched server value

#### Scenario: Background refetch does not clobber unsaved Notifications edits

- **WHEN** an admin is mid-edit in the Settings → Notifications
  from-email field, has not yet saved, and the settings query refetches in
  the background
- **THEN** the admin's unsaved input is not overwritten by the refetched
  server value

#### Scenario: Background refetch does not clobber unsaved Periods or Reminders edits

- **WHEN** an admin is mid-edit in any Settings → Periods field (e.g.
  deadline days, grace period) or the Settings → Reminders default-timezone
  select, has not yet saved, and the settings query refetches in the
  background
- **THEN** the admin's unsaved input is not overwritten by the refetched
  server value

#### Scenario: Save succeeds while landing-page revalidation fails

- **WHEN** an admin saves the Identity or Notifications sub-tab, the
  underlying settings mutation succeeds, and the subsequent
  `/api/revalidate-org` call returns a non-2xx response or throws
- **THEN** the UI still shows its normal saved-success toast (the data write
  succeeded)
- **AND** the UI additionally shows a distinct revalidation-failure
  toast or log, so the admin knows the landing page cache may be stale
- **AND** a thrown `/api/revalidate-org` fetch never causes a successful
  save to be reported only as an error, with no success toast

#### Scenario: A legitimate server-side change reseeds a clean form

- **WHEN** any draft-holding Settings sub-tab form (Identity, Notifications,
  Periods, Reminders) has no unsaved edits (freshly loaded, or right after
  its own save completed) and the source query's data changes
- **THEN** the form fields update to reflect the new server values

#### Scenario: Correcting one invalid field preserves focus

- **WHEN** an administrator corrects one of multiple invalid Period Policy fields
- **THEN** focus stays in the edited field and Save remains blocked for other active errors

#### Scenario: Independent period-policy fields change before the next render

- **WHEN** an administrator changes period length to 14 days and grace period to 48 hours before the form rerenders
- **THEN** both committed values remain in the same unsaved period-policy draft
- **AND** neither field change restores the other field's earlier value

### Requirement: A pending settings save owns its visible draft

Identity, Notifications, Periods and Reminders settings forms MUST disable their
editable controls while their own save is pending. An edit handler MUST NOT reset
an in-flight mutation and allow an earlier save to clear newer input.

#### Scenario: Settings save is pending

- **GIVEN** a settings form submits its current draft
- **WHEN** the save has not settled
- **THEN** its editable controls and repeated save action are disabled
- **AND** the submitted values remain visible

#### Scenario: Settings save fails

- **WHEN** the pending settings save fails
- **THEN** the controls become editable again
- **AND** the draft remains available for correction or retry

### Requirement: Disabled reopen policy ignores inactive window errors

The Settings → Periods form MUST exclude `reopenWindowHours` raw-input errors
from its save gate while `allowReopenAfterPublish` is false. Disabling the
policy MUST preserve the last valid committed numeric window in the settings
draft. If an invalid raw window is retained for later correction, enabling the
policy again MUST validate that raw value before allowing another save.

#### Scenario: Admin disables reopening after entering an invalid window

- **GIVEN** the committed reopen window is valid
- **AND** the admin has entered an invalid raw reopen-window value
- **WHEN** the admin turns off “Allow reopen after publish”
- **THEN** the disabled window no longer blocks Save
- **AND** saving submits `allowReopenAfterPublish: false`
- **AND** the submitted `reopenWindowHours` remains the last valid committed
  value

#### Scenario: Admin enables reopening with suspended invalid input

- **GIVEN** an invalid raw reopen-window value was suspended while reopening
  was disabled
- **WHEN** the admin turns on “Allow reopen after publish”
- **THEN** the invalid raw value is shown as invalid again
- **AND** Save remains disabled until the admin enters a valid window

#### Scenario: Server echo replaces suspended invalid input

- **GIVEN** the admin saved a disabled reopen policy after suspending an
  invalid raw window
- **WHEN** fresh server settings provide a valid committed reopen window
- **THEN** the form replaces the suspended raw value with the committed value
- **AND** enabling reopening leaves the field valid and Save enabled

### Requirement: Default timezone is validated at the shared settings boundary

The complete AppSettings schema and an explicit `defaultTimezone` in the partial update schema MUST accept only identifiers resolvable by the runtime's IANA timezone database. Validation MUST use the same resolution contract as `ReminderPolicy.timezone`. Invalid non-empty values MUST fail at `defaultTimezone` before settings persistence or period deadline calculation. The complete settings schema MUST still require the field, while omission from a partial update MUST leave the property absent and MUST NOT manufacture a default.

#### Scenario: Complete settings contain a supported timezone

- **WHEN** complete settings contain a runtime-resolvable timezone such as `Europe/Moscow`, `UTC`, `Etc/UTC`, or `Asia/Tokyo`
- **THEN** shared settings validation accepts the value
- **AND** the validated value remains usable by the existing deadline calculation

#### Scenario: Complete settings contain an invalid timezone

- **WHEN** complete settings contain a non-empty but unresolvable `defaultTimezone`
- **THEN** validation rejects the settings at the `defaultTimezone` path
- **AND** the value cannot reach deadline calculation

#### Scenario: Partial update explicitly supplies an invalid timezone

- **WHEN** a partial settings update supplies an unresolvable `defaultTimezone`
- **THEN** validation rejects the update at the `defaultTimezone` path
- **AND** no settings writer receives the invalid value

#### Scenario: Partial update omits the timezone

- **WHEN** a partial settings update omits `defaultTimezone`
- **THEN** validation accepts the update
- **AND** the parsed patch still has no `defaultTimezone` property

### Requirement: Manual period dialogs reject reversed date envelopes

The Admin Periods create and edit dialogs MUST show an inline end-date error
and block submission when a supplied valid end date precedes its valid start
date, including when the deadline is empty. Correcting the range MUST remove
that error. A same-day range remains valid; create-mode omitted ends and
edit-mode explicit deadline clears MUST retain their existing semantics.

#### Scenario: Admin enters a reversed range

- **GIVEN** the Admin opens the New period or Edit period dialog
- **WHEN** valid supplied dates put the end before the start and the deadline is empty
- **THEN** the end field displays an associated inline error
- **AND** submission is disabled and no manual-period mutation is sent

#### Scenario: Admin corrects the range to the same calendar day

- **GIVEN** the dialog contains a reversed range
- **WHEN** the Admin changes its end to the start date
- **THEN** the range error clears and submission is enabled
- **AND** submission preserves the start and end-of-day UTC envelope
- **AND** an empty edit deadline remains an explicit null clear

#### Scenario: New period keeps its optional end

- **WHEN** the Admin creates a period without an explicit end date
- **THEN** the dialog does not report a range error solely because the end is empty
- **AND** the server retains ownership of the omitted-end default

### Requirement: Concurrent settings draft mutations preserve every edited field

Settings draft edits in the Periods form MUST merge into the latest draft state.
A toggle or field change MUST NOT rebuild the draft from a value captured at
render time, so a mutation applied in the same tick as another mutation keeps
both edits in the saved patch.

#### Scenario: Concurrent settings draft mutations preserve toggle state

- **GIVEN** the Periods form shows the committed unified activity view as off
- **WHEN** a numeric period field edit and the unified activity view toggle are
  applied in the same tick
- **THEN** the draft holds both the numeric value and the toggled value
- **AND** saving submits both values in the period-policy patch

### Requirement: Notification email form uses shared settings admission

Settings Notifications MUST admit its normalized from-email payload using the same shared settings contract as admin.updateSettings. Invalid syntax and an address over 254 characters MUST show the existing inline error and block Save before mutation. Empty/whitespace clearing, trimming and pending-draft ownership MUST remain unchanged.

#### Scenario: The from-email is too long

- **WHEN** the admin enters a syntactically valid 255-character address
- **THEN** the form shows the linked invalid-email hint and disables Save
- **AND** no update mutation occurs

#### Scenario: Valid input or clear is saved

- **WHEN** the admin enters a valid 254-character address, an ordinary trimmed address or empty/whitespace clear
- **THEN** Save emits the existing normalized address or null payload

### Requirement: Organization identity fields contain meaningful content

The `admin.updateOrganization` input and shared stored/public organization projections MUST reject `shortName` or `fullName` containing only whitespace. Nonblank values MUST retain their original characters and existing length and HTML-delimiter limits.

#### Scenario: Direct API input cannot save a blank identity

- **WHEN** either organization name contains only spaces, tabs or line breaks
- **THEN** the shared input validator rejects it before the organization write
- **AND** stored and public validators enforce the same boundary

#### Scenario: Nonblank names retain their content

- **WHEN** a valid organization name contains meaningful content and surrounding spaces
- **THEN** validation preserves its original characters

### Requirement: Period policy integer fields validate the raw draft without browser sanitization

The Settings → Periods integer fields (period length, default deadline days,
grace period hours, auto-archive weeks and reopen window hours) SHALL validate
the admin's draft text only with the field's integer parser. The browser
control SHALL NOT sanitize, normalize or step the text while it is being
edited. Invalid draft text SHALL remain visible exactly as entered, with its
inline bounds error, and Save SHALL stay disabled until every active field
holds a whole number within bounds. A valid draft MAY be re-rendered in
canonical integer form after it commits. Each field SHALL state its accepted
range in its accessible description.

#### Scenario: A non-numeric draft stays visible

- **WHEN** an admin types `12days` into Reopen window (hours) while reopen is allowed
- **THEN** the field shows `12days`
- **AND** the inline error reads `Whole number between 0 and 168 required`
- **AND** Save period policy is disabled

#### Scenario: A parser-accepted sign commits

- **WHEN** an admin types `+8` into Period length (days) with a saved value of 7
- **THEN** the draft commits 8 with no error

#### Scenario: The range is announced

- **WHEN** an assistive technology reads Period length (days)
- **THEN** its accessible description includes `Must be 1..31 days`

### Requirement: Manual period dialogs require parseable supplied envelope dates

The Admin Periods create and edit dialogs MUST reject a supplied start or end value that cannot produce a valid Date in their existing UTC submit format. The affected field MUST expose an associated inline error and submission MUST remain disabled until corrected. Valid dates, optional create ends, required edit ends and deadline semantics MUST retain their existing behavior.

#### Scenario: A supplied envelope date is unparseable

- **WHEN** a supplied start or end value cannot produce a valid submit Date
- **THEN** its field exposes an associated validation error
- **AND** submission is disabled and no manual-period mutation is sent

#### Scenario: An invalid envelope date is corrected

- **GIVEN** an invalid start or supplied end value blocks the dialog
- **WHEN** the Admin corrects it to a valid ordered envelope
- **THEN** its field error clears and submission is enabled
- **AND** submission preserves the existing UTC start and end-of-day values
