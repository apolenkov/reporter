# web-loading-performance

## Purpose

Keep expensive web work demand-driven so unrelated data, packages, fonts, or
fallbacks do not delay the surface a user is trying to reach.

## Requirements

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

### Requirement: Application fonts are self-hosted through next font

The root layout MUST load Onest through `next/font` with both its cyrillic and latin subsets so Russian and English interface text render in one typeface with working tabular figures. The sign-in page MUST load the display font Literata through `next/font` with the same subsets, and other routes MUST NOT load it. The application MUST NOT render a blocking `fonts.googleapis.com` stylesheet or preconnect tags.

#### Scenario: The root document renders

- **WHEN** any application route is loaded
- **THEN** the interface font variable is applied through Next-generated font assets
- **AND** no Google Fonts network stylesheet is required for first render

#### Scenario: The sign-in page renders

- **WHEN** a visitor opens the sign-in page
- **THEN** its wordmark and headings use Literata

#### Scenario: A signed-in route renders

- **WHEN** a user opens a report, dashboard or admin route
- **THEN** the route does not request the display font

#### Scenario: A screen mixes Russian and English text

- **WHEN** a table row shows a Russian name beside an English label and a number
- **THEN** all of it renders in Onest without a second typeface for the Cyrillic part
- **AND** digits styled as tabular have equal advance widths

### Requirement: Suspense fallbacks correspond to real suspension

Data-heavy route pages that use non-suspending TanStack `useQuery` hooks MUST express loading and errors in their client components and MUST NOT wrap those components in page-level Suspense solely to suggest data streaming. Suspense MAY remain for `next/dynamic`, lazy chunks, `useSearchParams`, or a component that actually suspends.

#### Scenario: A weekly report route waits for client data

- **WHEN** its `useQuery` request is pending
- **THEN** the report client renders its explicit skeleton/readiness state
- **AND** no page-level Suspense fallback claims to be streaming that request

#### Scenario: A dynamic slide or chart chunk loads

- **WHEN** a lazy/dynamic component suspends while its code is fetched
- **THEN** its local Suspense or dynamic loading fallback may render

### Requirement: Dashboard Recovery Replaces Stalled Initial Reads

Manual Retry, the initial-load stall timeout and unsettled history restoration
SHALL start a new attempt when a dashboard query has no data and its request
remains in flight. Recovery SHALL cancel only that exact query before restarting
it. Settled reads SHALL retain their ordinary refetch behavior.

#### Scenario: A dashboard initial read does not settle

- **WHEN** recovery targets an unresolved initial review, weekly-report or activity read
- **THEN** a replacement request starts
- **AND** its successful result replaces the stalled state
- **AND** a late result from the cancelled attempt does not overwrite it

#### Scenario: A sibling dashboard read is already ready

- **WHEN** recovery restarts another stalled read
- **THEN** the ready sibling retains its data and is not restarted

#### Scenario: A settled dashboard read is retried

- **WHEN** a completed or failed read is explicitly retried
- **THEN** it follows ordinary refetch behavior without cancelling unrelated queries

### Requirement: Heavy packages and Trends tables use narrow entry points

The Next.js web build MUST optimize imports for `lucide-react`. Trends MUST import its concrete table modules directly rather than evaluating a UI barrel or requesting client-only chart chunks. Pending Trends queries MUST retain local query-loading skeletons named Loading data without hiding ready sibling sections.

#### Scenario: Trends renders ready and pending sections

- **WHEN** one Trends query is ready while another remains pending
- **THEN** the ready section renders its directly imported table
- **AND** only the pending section shows its local query-loading skeleton

### Requirement: The browser loads one interface language

The web app SHALL send a reader only the dictionary of the language in use, apart from the first-load JavaScript.

#### Scenario: A Russian reader opens a page

- **WHEN** the page loads with the Russian locale
- **THEN** the Russian dictionary is fetched and the English one is not

#### Scenario: The reader switches the language

- **WHEN** the reader chooses the other language
- **THEN** its dictionary is fetched and the page keeps what was typed
- **AND** the page, its messages and the title of the browser tab are in that language without a reload

### Requirement: The production build enforces a page weight budget

The web build SHALL fail when a route's client JavaScript or a dictionary exceeds its budget, or when a
dictionary, or any single text of two or more words from it, ships with a page or shares a chunk with the
other one. A one-word text MAY stay undetected, because code legitimately contains such words.

#### Scenario: A route outgrows the budget

- **WHEN** `next build` produces a route over the budget
- **THEN** the build fails and names the route and its size

### Requirement: Heavy off-screen surfaces load on demand

The web app MUST load surfaces that are absent from the first screen — editing
dialogs, the report assistant and the feedback widget — on demand through
`next/dynamic`, so they do not join the initial route weight. The lead form
dialogs chunk MUST NOT be requested when the page mounts. It is requested by a
pointer or focus on an add trigger, by clicking a trigger, or when another
dialog state opens. The last handled Add risk, Decision and risk prefill
signals MUST be kept outside the lazy dialog module, so a click made while the
chunk is still loading opens the dialog once the chunk arrives. Their trigger
or existing loading placeholder MUST remain in place while their chunk loads.

#### Scenario: An overview screen opens without dialogs or the assistant panel

- **WHEN** a reader opens a report entry screen in its default overview mode
- **THEN** the lead form dialog chunk is not requested during page load
- **AND** the dialogs, report assistant and feedback widget chunks are not part
  of the initial route JavaScript
- **AND** opening a dialog, the assistant or the feedback surface (by press or
  hover for add triggers) loads its chunk and works as before

#### Scenario: A lead clicks Add risk or Decision before the dialog chunk loads

- **WHEN** a lead clicks Add risk or Decision in Slides while the dialog chunk
  is still loading
- **THEN** the click signal is remembered outside the lazy dialog module
- **AND** the dialog opens as soon as the chunk finishes loading

### Requirement: Slides load apart from the report

The web app SHALL keep the slide decks out of the first JavaScript of the report pages and fetch the deck of the
reader's role once the report page is on screen.

#### Scenario: A reader opens a report and then Slides

- **WHEN** the deck has arrived and the reader switches to Slides
- **THEN** the deck shows without another request for its code

#### Scenario: A link opens Slides directly

- **WHEN** the deck has not arrived yet
- **THEN** the slide skeleton holds its place until the deck shows

#### Scenario: The deck does not arrive

- **WHEN** the deck fails to load and the reader opens Slides
- **THEN** the page, with the text typed on it, stays in place
- **AND** a retry asks for the deck again
