# first-screen-from-server Specification

## Purpose

Put the first screen's main data in the server's first response: signed-in
screens prefetch and hydrate their main query before client scripts finish,
prefetching is pure acceleration that never breaks or changes the screen, and
hydrated state belongs to its signed-in owner so private data never crosses
sessions.

## Requirements

### Requirement: Signed-in screens receive their main data from the server

The shared signed-in app layout at `/reporter`, `/head`, `/reports`, `/admin`,
`/pdf-exports` and `/feedback` MUST prefetch `auth.me` on the server for a
request with credentials and hand the result to the browser through
`dehydrate` and `HydrationBoundary`. Each of the five entry screens —
`/reporter/report/[reportId]`, `/head/dashboard`, `/head/report`, `/reports` and
`/reports/trends` — MUST
prefetch its main query on the server with the same query key and parameters as
its client `useQuery`, and MUST include the loaded main text in the server HTML
when the API answers. That text MUST be in its place in the page, not in a hidden
streamed segment behind a placeholder. The server MUST use a query client of its
own for every HTTP request.

#### Scenario: A signed-in reader opens a report screen

- **WHEN** the API answers `auth.me` and the screen's main query within the
  prefetch budget
- **THEN** the HTML response already contains the main text of that screen
- **AND** the browser hydrates the same query result instead of requesting it
  again immediately after opening

#### Scenario: A lead opens a report on a phone

- **WHEN** the server HTML of the report arrives and scripts are not loaded yet
- **THEN** the header, the readiness summary and the records are already shown as they were read
- **AND** the form takes no input until its scripts work, so no typed text is lost
- **AND** saving starts only after the draft is seeded in the browser

#### Scenario: Two readers load screens at the same time

- **WHEN** two HTTP requests carry different auth cookies
- **THEN** each request builds its own query client and dehydrated state
- **AND** neither reader's HTML contains the other reader's data

### Requirement: Server prefetch only forwards the auth cookie to the API

The server prefetch transport MUST call only the configured API base URL and
MUST forward the auth cookie only as `get-server-session.ts` does: an explicit
`cookie` header containing the auth cookie for the API host, with no cookie
header when only the development auth fallback is used. Server calls MUST use
`cache: "no-store"` and MUST NOT put personal responses into a shared cache;
dynamic pages MUST keep `Cache-Control: private, ... no-store`.

#### Scenario: The server calls a procedure for a signed-in reader

- **WHEN** a server prefetch runs with an auth cookie
- **THEN** its fetch goes to the configured API URL with `cache: "no-store"`
- **AND** the cookie header is sent to that API request only

### Requirement: Server prefetch never breaks or changes the screen

The server prefetch MUST be an acceleration only. An API error, an access
denial, a missing or expired session, or an answer taking longer than 1.5 s MUST
NOT throw out of the page, MUST NOT render another user's data and MUST leave
the browser to request the data as it does today. Failed, rejected or pending
prefetches MUST NOT be dehydrated. Role and sign-in redirects MUST remain where
they are. A lead who opens `/reporter/report` as a document MUST be redirected to
the open week on the server, with the same query the browser redirect keeps; after
a link the browser redirect stays.

#### Scenario: The API fails or is slow during prefetch

- **WHEN** `auth.me` or the main procedure rejects or does not answer within
  1.5 s
- **THEN** the server returns the page without that query in its dehydrated
  state within the prefetch budget
- **AND** the browser shows the existing loading or error state and requests the
  query itself

#### Scenario: A reader has no session or an expired session

- **WHEN** the auth cookie is absent, expired or refuses the screen's role
- **THEN** no protected data is prefetched for that reader
- **AND** the existing redirect or unavailable-page behavior is unchanged

### Requirement: Hydrated screens do not immediately repeat their main request

After hydration, the client MUST consider the prefetched main query fresh for
its configured stale time, including the bare `/head/report` route whose alias
would otherwise refetch on mount. A cached result from an earlier visit MUST
still refresh before canonical redirection chooses the current active report.

#### Scenario: A prefetched screen mounts in the browser

- **WHEN** the server HTML with dehydrated main data is hydrated
- **THEN** no immediate duplicate request for that query is sent

#### Scenario: A returning visit has only an older cached active report

- **WHEN** the bare `/head/report` route mounts with a cached report from an
  earlier visit and no fresh server prefetch
- **THEN** the active report is requested again before the canonical redirect
  uses its id

### Requirement: Prefetched data hydrates only for its signed-in owner

The hydration boundary MUST receive the user id of the server `auth.me` answer
whose data it carries. It MUST NOT hydrate that state when the current client
`auth.me` belongs to another user or has ended. A remount or a back navigation
to an earlier server state MUST obey the same guard. Each server answer MUST enter
the cache once: a remount or a role change MUST NOT put it back over newer data.
When the signed-in user changes or signs out, every cached query except `auth.me`
MUST be removed. When the same user loses authoring rights, the active report,
the drafts, the overview and the private part of the history MUST be removed.

#### Scenario: Another user signs in in the same tab

- **WHEN** user A's prefetched screen is open and `auth.me` switches to user B
- **THEN** remounting the page does not hydrate A's state
- **AND** none of A's private queries remain in the cache and A's text is absent

#### Scenario: Back navigation returns to an earlier server state

- **WHEN** the reader returns to a routed state whose owner differs from the
  current `auth.me`
- **THEN** the boundary does not hydrate that state

### Requirement: A dialog that fails to load keeps the page

Dialogs of the lead report load separately from the first screen. When that
download fails, the page and the text typed on it MUST stay and a small window
MUST offer Retry and Close. Retry downloads again and opens the dialog the person
asked for; another failure keeps the offer. Close withdraws the request, so the
next press asks for the dialog anew.

#### Scenario: The network drops while a dialog is opening

- **WHEN** a lead presses Submit and the dialog download fails
- **THEN** the report stays on the screen under a window with Retry and Close
- **AND** pressing Retry opens the submit dialog without a page reload

### Requirement: Server calls carry the original client IP and trust only reliable session answers

Server calls to the API during prefetch and session lookup MUST forward the
incoming `X-Forwarded-For` header value unchanged, and MUST omit the header
when the incoming request had none. A 429, a transport error or an invalid
`auth.me` body MUST count as an unavailable session, not as an anonymous or
wrong-role person. `RoleGate` MUST render the page when the session is
unavailable and MUST keep showing the forbidden page only for a reliable
authenticated role denial or a reliable anonymous answer. API role middleware
remains the security boundary and MUST still deny a wrong-role session.

#### Scenario: The client IP chain reaches the API

- **WHEN** Caddy forwards a request with `X-Forwarded-For`
- **THEN** every server prefetch and session call sends the same header value
- **AND** no `X-Forwarded-For` header is sent when the incoming request had none

#### Scenario: The session lookup is rate limited or fails

- **WHEN** `auth.me` answers 429 or the network fails during the server gate
- **THEN** the page renders without the forbidden wall and the browser decides
- **AND** a role-protected API procedure still rejects the wrong role itself

### Requirement: Prefetch runs only for full document navigations

Server prefetch MUST run only when the request header `sec-fetch-dest` equals
`document`. A client-side transition inside the application and a request
without that header MUST skip prefetch and render as before the change. Moving
a lead from the bare report address to the report-number address MUST reuse the
already loaded queries without repeating them.

#### Scenario: The reader navigates inside the app

- **WHEN** a client-side transition requests a screen without
  `sec-fetch-dest: document`
- **THEN** the server makes no prefetch API calls
- **AND** the page renders its normal client loading path

#### Scenario: A lead opens the report-number address

- **WHEN** the lead moves from the bare report entry to the canonical report id
  URL after the first screen has loaded
- **THEN** the screen does not repeat its prefetched queries

### Requirement: Dashboard relative times follow the newest data and the current clock

The head dashboard MUST take `now` for relative times from the maximum of the
weekly report, review and activity query update times on the first render,
so the server and the first client render agree. After hydration it MUST use
the current clock, so an edit made after the weekly report loaded is shown
with its real age.

#### Scenario: The weekly report loaded an hour ago and an edit happened 20 minutes ago

- **WHEN** the dashboard renders for a reader after hydration
- **THEN** the queue row says the edit was 20 minutes ago, not just now
- **AND** the first server render uses the newest query update time

### Requirement: Server and first client render show the same timestamps

Comment timestamps, the shared review comment list, history dates and exact
times MUST use the organization timezone on the server, on the first client
render and after hydration, so the markup matches and a day and its time never
disagree. A shown time of day MUST carry the zone label. The reader's local
timezone MUST NOT change them.

#### Scenario: A comment written at 13:00 Moscow time is shown

- **WHEN** the organization timezone is Europe/Moscow and a reader in any
  timezone reads a comment written at 10:00 UTC
- **THEN** the server markup, the first client render and the hydrated page show
  13:00 MSK
- **AND** React reports no markup mismatch

#### Scenario: A report was submitted at 12:00 on the organization clock

- **WHEN** a reader in another timezone opens the history
- **THEN** the server and client renders both show 12:00 and the organization day

### Requirement: One server auth.me answer serves the request and screen reads run in parallel

On a document request the layout prefetch, the server `RoleGate` check and the
screen prefetch MUST share the same request-scoped query client and one
`auth.me` API answer. Repeating the lookup within the request MUST NOT send a
second `auth.me` request. When the report id is known, the screen's base reads
and target reads MUST start in parallel rather than in sequential rounds.

#### Scenario: A signed-in reader opens a report document

- **WHEN** the layout, `RoleGate` and the report screen render for one document
  request
- **THEN** they use one `auth.me` answer and the API receives one `auth.me`
  request
- **AND** the report screen starts its base and target reads together

### Requirement: Real hydration matches and repeats no prefetched request

Hydrating the server markup through `hydrateRoot` on the head dashboard and the
lead report MUST NOT emit React warnings or recoverable hydration errors, and
MUST NOT repeat their prefetched API requests immediately after open. The test
suite MUST also cover a session user switch, an early dialog click before its
chunk loads, a 429 session answer and a dashboard open for a long time.

#### Scenario: The dashboard or lead report opens in the browser

- **WHEN** the server HTML is hydrated with `hydrateRoot`
- **THEN** there are no React warnings or hydration errors
- **AND** no prefetched query is requested again immediately

### Requirement: Server and client render the same text

Server prefetch MUST NOT introduce hydration mismatches: dates, period labels,
locale and viewport width MUST produce the same text on the server and on the
first client render. The locale dictionary used by the server render MUST match
the locale hydrated by the client.

#### Scenario: A screen with dates renders on the server and hydrates

- **WHEN** a hydrated screen renders dates, period labels or counts
- **THEN** its first client render matches the server markup
