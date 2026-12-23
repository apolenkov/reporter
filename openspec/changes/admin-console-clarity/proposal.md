## Why

The admin screens show internal identifiers and codes where an administrator
needs a decision: UUIDs in the failed-export list, `BAD_REQUEST` and
`email-reminder` in the action log and jobs tabs, English procedure names in the
Russian interface, and duplicate status messages on the AI screen. The action
log also searches only the rows already loaded in the browser, and the feedback
inbox tells people to use a tool that may not be present in the build.

## What Changes

- The Action Log searches and filters on the server over the whole history:
  optional `query` (operation, actor, actor name, correlation id, up to 100
  characters) and `failedOnly` are accepted by the list procedure and built with
  Prisma. The client adds operation codes whose visible labels match the query,
  the server resolves matching user names, and search and the failure toggle
  live in the page address after a 300 ms typing pause. Previous rows stay on
  screen while the next search loads and open details remain open.
- The Action Log shows readable operation and failure-reason labels from the
  ru/en dictionaries; the operation dictionary covers exactly the router
  mutations. Unknown codes get a generic label while the raw code stays in
  Details. The raw target id is no longer a second line.
- The Action Log table uses the shared table primitive; headers and cells keep
  the same column count at every width and the table scrolls instead of
  clipping on medium screens.
- Below 40 rem the Action Log renders cards with time and status first, then
  operation and person; horizontal scrolling and its hint are removed.
- Empty lists and filtered no-match results are distinct states; the no-match
  state offers a filter reset.
- Jobs queue names are localized and show their failure count beside the
  search field under a visible caption. Raw job identifiers, names and stack
  traces move to a per-row Details disclosure with copy; retry, remove and
  details button names include the job time, and removal confirmation and
  notifications name the job, its time and error. The failed-export list shows
  the report week as a link and the requester name instead of identifiers and
  renders a placeholder when that name is empty; the response adds only the
  report period and requester name.
- The feedback inbox keeps its no-record and filtered no-match states, does not
  promise a screenshot, and uses live copy and shared color tokens without an
  unreachable "tool absent" branch.
- Reopen requests use singular status labels on cards, compute the week label
  through the shared formatter, keep filter controls inside 320 px with 44 px
  touch targets, and place the respond action after the reason on narrow
  screens.
- The AI provider screen has one status line and a step strip with the current
  step marked by `aria-current="step"` and completed steps marked with a check;
  the next-step hint stays only for disabled and superseded states, duplicate
  numbering and unused copy keys are removed.
- "Today" is the organization's calendar day: relative days, the past-deadline
  notice, the start of a new reminder policy or period and the Trends windows.
  Period and validity dates stay UTC dates.
- Admin and PDF-export mutation failures use the shared client error formatter
  with a plain-language prefix instead of showing `err.message` directly; known
  rule refusals keep their localized reason.

## Non-goals

- No permission changes, database migrations, new libraries or new queues.
- The report-assistant evaluation is not part of this change.

## Impact

Shared action-log input schema and PDF recovery projection, the admin action
log API/service/repository, and admin, review, feedback, PDF-export and
organization UI with their ru/en dictionaries and tests.
