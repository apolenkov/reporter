## Why

On a slow phone the main text of the lead report, the head dashboard, the head
report and the history appears after 4.9–6.5 s, although the first paint takes
about a second. The page waits for all scripts, then for `auth.me`, then for its
main query, and only then draws the content. The screens also jump when a
placeholder has a different size from the loaded content.

## What Changes

- After sign-in the shared app layout prefetches `auth.me` on the server into a
  per-request query client and passes the result through `dehydrate` and
  `HydrationBoundary`.
- Each of the five entry screens prefetches its main query on the server with
  the same query key and parameters as its client `useQuery`, forwarding the
  auth cookie only to the API, and hydrates the data before the browser paints.
- Prefetching is an acceleration only: an API error, a forbidden role or a wait
  longer than 1.5 s leaves the page as it is today, without server data, and the
  browser loads it as before.
- A lead who opens the entry address as a document goes to the open week on the
  server; role and sign-in redirects keep their current places.
- The lead report takes no input until its scripts work, so nothing typed early
  is lost.
- Prefetched data stays fresh long enough that the browser does not immediately
  repeat the request.
- Private data never enters a shared cache: every request gets its own query
  client, server calls use `cache: "no-store"`, and dehydrated state contains
  only successful responses for that request.
- Dehydrated state carries the user id of the same server `auth.me` answer and
  is not hydrated when the client `auth.me` belongs to another user or is
  anonymous; when the user changes, every cached answer but `auth.me` goes.
- Server calls forward the client IP header Caddy sent, hydrate and gate only
  on a reliable session answer, prefetch only on document navigations, and
  share one `auth.me` answer across the request. The layout, `RoleGate` and the
  screen use that same answer, and the screen's reads start in parallel.
- Prefetch runs only when `sec-fetch-dest` is `document`; client-side
  navigation and requests without that header render as before.
- The dashboard uses the newest of its three query update times for the first
  render and the current clock after hydration.
- Comment timestamps and history use the organization timezone, with the zone
  label on times, on the server, on the first client render and after hydration.
- Lead form dialogs load their chunk only on a trigger press, hover or focus;
  the last handled add signals live outside the lazy module. A failed download
  keeps the page and offers Retry and Close.
- The overview week grid always renders its week tabs and `data-week`
  attribute; the container query alone shows the narrow layout.
- Tests exercise real `hydrateRoot` hydration on the dashboard and lead
  report, user switches, early dialog clicks, 429 session checks and a
  dashboard open for a long time.
- The overview and trends placeholders reserve the same structural space as the
  loaded records section, `overview-record` rows and the trends changes block.
- Heavy surfaces that are not on the first screen (dialogs, the report
  assistant and the feedback widget) load on demand through `next/dynamic`.

## Out of scope

API addresses, roles, procedures, request or response shapes; the sign-in and
other routes outside the five entry screens; new dependencies.

## Impact

- Specs: `first-screen-from-server`, `web-loading-performance`,
  `loading-layout-stability`.
- Code: `apps/web/src/shared/server/query`, `apps/web/src/app/(app)/layout.tsx`,
  the five entry pages, the lead overview and trends skeletons, and the lazy
  boundaries for heavy surfaces.
