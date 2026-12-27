# admin-console-clarity Specification

## Purpose

Keep admin screens readable for decisions: raw codes, identifiers and server
errors stay in details, moments use the organization clock, and one failure
block with retry and unsaved-edit protection replaces silent loss.

## Requirements

### Requirement: Jobs queues are named in the interface language with failure counts

The failed-jobs queue selector MUST show localized queue names with the failure
count of each queue when the count is available, and MUST sit in the tab header
next to the search field. The technical queue names MUST remain the option
values and the selected queue MUST NOT change when counts refresh.

#### Scenario: An admin opens the failed jobs tab

- **WHEN** the queue counts are loaded
- **THEN** every queue option shows its localized name and its failure count
- **AND** the selector is placed next to the search field

#### Scenario: Counts are still loading

- **WHEN** the queue counts have not arrived yet
- **THEN** the selector still shows localized names without inventing a count

### Requirement: Failed jobs keep raw identifiers in details

The failed-jobs table MUST NOT show raw job identifiers or job names as primary
row text. Each row MUST provide a details disclosure containing the raw job id,
job name, error and stack trace, and a copy action that copies that object. The
queue selector MUST show a visible localized caption and MUST NOT embed raw
identifiers in its accessible name. Retry, remove and details buttons MUST
include the job's formatted time in their accessible names. The removal
confirmation and the retry/removal notifications MUST name the job, its time
and its error instead of the internal job id.

#### Scenario: An admin opens a failed job row

- **WHEN** a failed job is listed in the jobs tab
- **THEN** the row shows the error, attempts, time and actions without the raw job id or name
- **AND** opening Details shows the raw id, name and stack trace and offers copy

#### Scenario: An admin removes a failed job

- **WHEN** an admin opens the removal confirmation and confirms it
- **THEN** the confirmation names the job, its time and error without the internal job id
- **AND** the success notification names the same job, time and error

#### Scenario: An admin moves through failed job actions

- **WHEN** the admin focuses retry, remove or details on a failed job
- **THEN** the accessible name includes the job's formatted time

### Requirement: Failed PDF exports are identified by report week and requester

The failed-export list response MUST include the report period start and end
and the requester name in addition to the existing allowlisted fields, without
widening access. The main row MUST show the report week and date range as a link
to the report, the requester name and the creation time. Raw job, report and
requester identifiers MUST NOT be primary row text; they MUST remain available
in a per-row details disclosure with a copy action. An empty requester name
MUST NOT fail the response or the list and MUST render a localized placeholder
instead.

The Admin Jobs tab MUST show the durable failure list when its PDF queue is
selected, separately labeled alongside the existing queue operations. A
retained queue ID alone MUST NOT hide the canonical durable action because
the queue payload is not visible to the client. Other queues MUST NOT request
the durable list. An empty embedded list adds no card.
The separate PDF exports route and its existing access policy remain; the
navigation menu MUST omit its separate link.

#### Scenario: A failed export is listed

- **WHEN** a head or admin opens the failed-export list with one row
- **THEN** the row shows the report week as a link to the report and the requester name
- **AND** the raw identifiers are available in the row details and copy output

#### Scenario: A requester has an empty name

- **WHEN** a listed export's requester has an empty name
- **THEN** the list still loads and the row shows the "name not specified" placeholder

#### Scenario: The list is empty

- **WHEN** there are no failed exports
- **THEN** the empty state says there are no failed exports without claiming every export has finished

### Requirement: Feedback inbox separates empty and filtered states

The feedback page MUST distinguish an inbox with no records from a filtered
result with no matches. The no-record state MUST explain where feedback records
come from without promising a screenshot, and the page MUST NOT keep an
unreachable "annotation tool absent" branch. The no-match state MUST show a
reset action. Feedback surfaces MUST use shared color tokens and plain-language
copy.

#### Scenario: No feedback exists

- **WHEN** the inbox is empty
- **THEN** it explains that records come from the annotation tool without promising a screenshot
- **AND** it does not mention a build without the tool

#### Scenario: Filters match nothing

- **WHEN** records exist but the active filters match none
- **THEN** the page shows a no-match state with a reset action
- **AND** resetting restores the unfiltered list

### Requirement: Reopen controls fit narrow screens and use singular card statuses

The reopen filter MUST fit within 320 CSS pixels in both languages, wrapping
into a two-column grid on narrow screens, and every filter button MUST be at
least 44 CSS pixels tall on touch screens. Card status labels MUST be singular
and distinct from the plural filter labels. The card MUST format the report week
through the shared week formatter. On narrow screens the respond action MUST
appear after the reason and span the available width.

#### Scenario: An admin opens reopen requests at 320 px

- **WHEN** the reopen tab is rendered at 320 CSS pixels in Russian or English
- **THEN** the filter stays inside its border with 44 px targets
- **AND** a pending card shows the singular pending status and the respond action after the reason, full width

### Requirement: AI provider status is one line with an accessible step strip

The AI provider summary MUST show one status line and a step strip. The current
step MUST be marked with `aria-current="step"` and a distinguishing color;
completed steps MUST show a check mark. Duplicate status messages and the
`01`/`02` section numbering MUST NOT be shown. The "Next: …" guidance line MUST
be shown for the disabled and superseded states only, and unused next-step copy
keys MUST NOT remain in the dictionaries.

#### Scenario: An admin opens an unconfigured provider

- **WHEN** the provider has lifecycle `none`
- **THEN** the summary shows one status line and the configure step is marked current
- **AND** no duplicate status paragraph or numeric section eyebrow is rendered

#### Scenario: The provider is disabled or superseded

- **WHEN** the provider state is disabled or superseded
- **THEN** the summary shows the "Next: …" guidance line with that state's hint

### Requirement: Admin and PDF-export mutation failures use the shared error formatter

Mutation failures in the admin and PDF-export surfaces MUST be formatted through
the shared client error formatter with a localized phrase describing the failed
action, instead of showing a raw `error.message`. A refusal by a known rule
(such as deleting the signed-in administrator, attaching a non-lead or attaching
to an archived activity) MUST show its localized reason after the action prefix
instead of the generic invalid-link message; the reason texts MUST live in the
ru and en dictionaries.

#### Scenario: A mutation fails with a network error

- **WHEN** an admin mutation or failed-export retry fails
- **THEN** the toast starts with the localized action phrase and includes the formatted error detail

#### Scenario: A server rule refuses a user or activity change

- **WHEN** the server rejects deleting oneself, attaching a user without the lead role or attaching to an archived activity
- **THEN** the toast starts with the localized action phrase and shows the localized reason instead of "the link is invalid"

### Requirement: Admin and export moments use the organization time zone

`auth.me` MUST hydrate the organization time zone from the settings
`defaultTimezone` alongside the organization names, and web screens MUST read
it through one session hook. Moments shown in the admin Jobs, Reopen and Action
Log lists and in the failed-export recovery list MUST be formatted through the
shared organization-time formatter in the organization's time zone: the
session organization clock for admin and dashboard surfaces and an
`organizationTimeZone` field returned by the failed-export list response for
exports. The formatter MUST include the year when the moment's year in the
organization's time zone differs from the current year there. Moments MUST
include the organization zone label; raw ISO values in details remain
unchanged. Permissions, cookies, tokens and existing response fields MUST NOT
change. The Reopen, Jobs and Action Log admin tabs MUST load without waiting
for settings, so a failed settings read only affects the settings-bearing tabs.

#### Scenario: An admin views moments in the organization's time zone

- **WHEN** the admin opens the Jobs, Reopen or failed-export list and an event crosses a day boundary between UTC and the organization's time zone
- **THEN** the moment shows the organization's day and time with the zone label
- **AND** a moment from another year shows its year
- **AND** raw values in details remain available

#### Scenario: Admin tabs do not depend on settings for the clock

- **WHEN** the admin opens the Reopen, Jobs or Action Log tab and the settings read fails
- **THEN** the tab still renders its rows and their actions using the organization time zone from the session
- **AND** the settings error does not replace the tab content

#### Scenario: Failed exports without a surrounding settings screen

- **WHEN** the failed-export recovery list is read
- **THEN** the response carries `organizationTimeZone`
- **AND** the row creation time and details use that zone without changing access

### Requirement: Every shown time of day is on the organization clock with its zone

Wherever a web screen or the printed report shows a time of day, it MUST be the
organization's time with the zone label, taken from the screen data or from the
session: feedback records and their replies, item comments, the AI runtime
failure notice, the draft save time, the load time of stale data and the exact
times hinted on history dates. A moment from another year MUST show its year,
except where only the clock time is shown. Formatting MUST require an explicit
time zone. Dates without a time of day are not changed.

#### Scenario: The server and the browser are in another zone

- **WHEN** a comment was written after the organization's date changed and before the UTC date did
- **THEN** the server markup and the hydrated page show the same organization date, time and zone label

### Requirement: The deadline time field names its time zone

The period policy's deadline time field MUST show the organization time zone by
name next to the field, in the interface language. It MUST NOT send the reader
to another tab to find the zone.

#### Scenario: An admin sets the deadline time

- **WHEN** the organization time zone is Europe/Moscow and the admin opens the period policy
- **THEN** the field label carries the zone label and its hint names Europe/Moscow

### Requirement: Raw identifiers and server errors stay in record details

A record row of the admin lists and the export retry message MUST NOT show a raw
identifier or the server's untranslated failure text. They MUST name the actor,
the report or the failure in words in the interface language. The raw value MUST stay available in
the record's details with a control that copies it.

#### Scenario: An action's actor is not in the directory

- **WHEN** the Action Log shows a record whose actor has no name
- **THEN** the row says who it was in words, such as a deleted user or the system
- **AND** the details carry the actor's identifier and copy it

#### Scenario: A background send or job failed

- **WHEN** a failed job or reminder send is listed
- **THEN** the row says in a short phrase that it failed
- **AND** its details carry the original failure text and copy it

#### Scenario: A failed export is retried

- **WHEN** the admin retries a failed export
- **THEN** the message names the report by its week and dates, not by an identifier

### Requirement: "Today" is the organization's calendar day

Default dates and windows that start from "today" MUST take the calendar day in
the organization's time zone, not the UTC day: the start date of a new reminder
policy, the default start of a new period (the Monday on or after that day) and
the end of both Trends windows, on the server prefetch as in the browser.
Relative day counts and the past-deadline notice MUST use the same calendar.
Period and validity dates themselves stay UTC dates.

#### Scenario: UTC and the organization are on different days

- **WHEN** it is 22:30 UTC on Monday and the organization time zone is Europe/Moscow
- **THEN** a new reminder policy is valid from Tuesday's date
- **AND** a new period is proposed to start on the following Monday
- **AND** the Trends window ends on Tuesday

### Requirement: One name per admin action

The system SHALL name adding a record “Add <record>” in the tab header, the dialog or form title, its submit button and
the empty state. Every admin section with search SHALL use a localized “Search <records>” hint in both supported languages.

#### Scenario: Adding a period or a reminder

- **WHEN** an administrator opens the periods or the reminders tab
- **THEN** the action reads “Add period” or “Add reminder” everywhere it appears
- **AND** the search hints read “Search periods…” and “Search reminders…” in English and “Поиск периодов…” and “Поиск напоминаний…” in Russian

#### Scenario: An admin changes language

- **WHEN** an admin switches between the two supported languages
- **THEN** search hints and first-launch actions follow the same naming rules in the selected language

### Requirement: One failure block with retry

The system SHALL show a failed load that can be repeated with the shared error state, compact inside a list or a
section, keeping the reason text, the alert role and the focus move to the retry button.

#### Scenario: A further page of reopen requests fails

- **WHEN** loading the next page fails
- **THEN** a compact error state announces the reason and focus moves to its retry button

### Requirement: An empty required field is named on Save

The system SHALL keep Save available in the product feedback and organization name forms with a changed, empty required
field, show the error at that field, move focus to it and send nothing.

#### Scenario: Saving an empty name

- **WHEN** an administrator clears an organization name and presses Save
- **THEN** the field says it has to be filled in and nothing is saved

### Requirement: Unsaved period changes are not dropped silently

The system SHALL ask before Cancel, Escape or a click outside drops changed fields of a new or an existing period.

#### Scenario: Closing a changed existing period

- **WHEN** an administrator changes a field of an existing period and presses Cancel
- **THEN** the system asks whether to discard the changes

### Requirement: Leaving with a list of unsaved edits asks first

The system SHALL ask before a link leaves the page while edits that a newer version replaced are listed.

#### Scenario: Staying on the page

- **WHEN** the author clicks a link and chooses to stay
- **THEN** the list of unsaved edits stays

#### Scenario: Switching the view of the same report

- **WHEN** the author follows a link to another view of the same report
- **THEN** nothing is asked and the list stays

### Requirement: The archive switch hint leaves the period picker free

The system SHALL open the hint of the archive switch below the switch.

#### Scenario: Pointing at the switch on a narrow screen

- **WHEN** the pointer rests on the archive switch
- **THEN** the hint opens below it and the period picker above stays visible
