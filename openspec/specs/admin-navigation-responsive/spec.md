# admin-navigation-responsive Specification

## Purpose

Defines Admin tab and primary navigation, Settings secondary navigation and the responsive access to operational alerts and records on every supported viewport.

## Requirements

### Requirement: Admin Home Shows Existing Operational Actions

On the Users landing section, the admin MUST see a compact action summary above
the existing people list, using only already requested admin data. It MUST link
pending reopen requests and failed jobs to their existing sections. It MUST NOT
issue additional requests or calculate unprovided submission counts.

#### Scenario: A current open period lacks submission counts on arrival

- **WHEN** the admin snapshot contains an open period but the active-period
  list has not yet been loaded
- **THEN** the summary links to Periods without inventing counts
- **AND** matching cached counts, if present, are explicitly last-known

#### Scenario: Confirmed empty actions

- **WHEN** the already requested counts confirm zero pending reopen requests and
  zero failed jobs, and the current snapshot has no open period
- **THEN** the summary is a single calm line, not an empty card
- **AND** absent or failed counts do not become confirmed zeroes

### Requirement: Admin Tab Strip Navigates Client-Side

The desktop admin tab strip MUST navigate between tabs client-side (via
`next/link` or an equivalent client-side router transition) rather than a
raw anchor full-page load. Switching tabs MUST NOT discard the React Query
cache or trigger a full document reload. The desktop strip and the mobile
`AdminTabsMobileSelect` picker MUST navigate to the same URL shape and MUST
behave the same way (both client-side) for the same tab selection.

#### Scenario: Clicking a desktop tab pill does not reload the page

- **WHEN** an admin on `/admin?tab=users` clicks the "Products" tab pill in
  the desktop tab strip
- **THEN** the URL updates to `/admin?tab=products` via client-side
  navigation, with no full-page reload
- **AND** any React Query data already cached for the admin panel remains
  cached across the transition

#### Scenario: Desktop and mobile tab pickers behave consistently

- **WHEN** the same tab is selected via the desktop pill strip and via the
  mobile `AdminTabsMobileSelect` picker
- **THEN** both navigations resolve to the same `/admin?tab=<id>` URL using
  client-side routing, with no behavioral divergence between the two entry
  points

### Requirement: The products-tab deep-link auto-expand does not re-fire on data-only refetches

The products-tab deep-link auto-expand effect MUST auto-expand the
`?product=<id>` panel on initial load, but MUST NOT re-open a panel the user
has manually collapsed solely because the underlying `products` data
reference changed. This governs `ProductsTab`
(`apps/web/src/features/admin/ui/products-tab/products-tab.tsx`). The effect MUST distinguish
a genuine new deep-link target (`productFilter` changing) from a data-only
refetch, and only the former re-triggers auto-expand once the user has manually
toggled the panel.

#### Scenario: A same-tab mutation does not reopen a collapsed deep-linked panel

- **GIVEN** an admin is on `/admin?tab=products&product=<id>` and has
  manually collapsed the auto-expanded panel
- **WHEN** the admin edits or archives a different product in the same tab,
  invalidating `admin.snapshot` and producing a new `products` reference
- **THEN** the deep-linked panel stays collapsed after the refetch

#### Scenario: A new deep-link target still auto-expands

- **GIVEN** an admin navigates to a new `?product=<id>` deep link for a
  different product
- **WHEN** the products tab renders with the new `productFilter`
- **THEN** the newly-targeted panel auto-expands, even if the user had
  previously collapsed a different panel

### Requirement: Admin Primary Navigation Fits Every Supported Viewport

The Admin route at `/admin` MUST expose every canonical Admin destination
without document-level horizontal overflow. At narrow and tablet widths where
the complete pill strip does not fit, the route MUST use the compact Admin
picker; the full pill strip MUST appear only at a width where all destinations
fit. Both presentations MUST preserve the same `/admin?tab=<id>` client-side
navigation contract, active destination, canonical destination order, pending
Reopen count, failed-job count, and an intentional token-driven `focus-visible`
treatment bounded to the active control. Both presentations MUST show the
destinations in the same three named groups: people and catalog, reporting,
system. Moving through the compact picker with the keyboard MUST NOT navigate
before the choice is confirmed.

#### Scenario: Tablet Admin navigation uses the compact picker

- **WHEN** an Admin opens `/admin?tab=settings` at 768 CSS px
- **THEN** the compact picker exposes all canonical Admin destinations,
  including Actions and Settings
- **AND** non-zero pending Reopen and failed-job counts remain visibly and
  accessibly discoverable beside the compact navigation
- **AND** the pill strip does not expand the document beyond the viewport
- **AND** the document has zero horizontal overflow

#### Scenario: Wide Admin navigation keeps the pill strip

- **WHEN** an Admin opens `/admin?tab=settings` at 1280 CSS px
- **THEN** the complete pill strip is visible in canonical order with Settings
  marked current
- **AND** keyboard focus on a pill uses the shared focus-ring token and remains
  bounded to that control
- **AND** the document has zero horizontal overflow

#### Scenario: Compact and wide navigation resolve the same destination

- **WHEN** the Admin chooses Products through the compact picker or the wide
  pill strip
- **THEN** both controls navigate client-side to `/admin?tab=products`
- **AND** the Products destination becomes active without a full document
  reload

#### Scenario: Responsive variants preserve operational counts

- **WHEN** one Reopen request is pending and the failed-job queue is non-empty
- **THEN** both the compact and wide Admin navigation surfaces expose the same
  two non-zero counts with accessible descriptions
- **AND** switching responsive presentation does not turn either operational
  signal into hidden information

#### Scenario: Arrow keys do not leave the page

- **WHEN** an Admin opens the compact picker and moves with the arrow keys
- **THEN** the current destination stays open until Enter confirms another one

### Requirement: Settings Secondary Navigation Is Discoverable on Narrow Screens

The Settings surface at `/admin?tab=settings` MUST expose every working
Settings section at 375 CSS px without relying on a visually clipped tab strip
or an undisclosed horizontal gesture. Its narrow control and wide Radix tab
list MUST operate the same active panel, preserve the existing section order,
retain the shared token-driven keyboard focus treatment, and MUST NOT duplicate
the top-level AI destination. A Settings section MUST NOT share its name with a
top-level Admin destination.

#### Scenario: Mobile Admin reaches every working Settings section

- **WHEN** an Admin opens Settings at 375 CSS px
- **THEN** one compact labelled control exposes Identity, Period rules,
  Timezone, and Notifications in documented order
- **AND** AI is absent because it is a top-level Admin destination
- **AND** the clipped horizontal Settings tab strip is not presented

#### Scenario: Selecting a mobile Settings section changes the active panel

- **WHEN** the Admin selects Notifications through the compact Settings control
- **THEN** the Notifications panel becomes active
- **AND** the corresponding desktop tab state remains synchronized in the
  shared tab model
- **AND** no Settings form, query, or save behavior changes

#### Scenario: Desktop Settings retains the existing tab presentation

- **WHEN** an Admin opens Settings at 768 CSS px or wider
- **THEN** the existing line-variant Radix tab list is visible without clipping
- **AND** the compact Settings control is not presented

### Requirement: AI Is a Canonical Top-Level Admin Destination

The Admin route MUST expose AI in its canonical wide and compact navigation at
`/admin?tab=ai`. The destination MUST render the AI Provider and Features
controls directly, preserve their `aiTab` and `aiFeature` deep-link state, and
MUST NOT require or emit a `settingsTab` query parameter.

#### Scenario: Administrator opens AI directly

- **WHEN** an Admin opens `/admin?tab=ai`
- **THEN** the AI destination is marked current in the active Admin navigation
- **AND** Provider and Features remain reachable without first opening Settings

#### Scenario: Responsive navigation resolves the same AI destination

- **WHEN** an Admin chooses AI through the compact picker or the wide pill strip
- **THEN** both controls navigate client-side to `/admin?tab=ai`
- **AND** the AI destination becomes active without a full document reload

#### Scenario: Legacy nested AI address is not retained

- **WHEN** an Admin opens `/admin?tab=settings&settingsTab=ai`
- **THEN** Settings resolves its canonical default section
- **AND** the route does not render AI or redirect to a compatibility alias

### Requirement: Mobile Admin operational alerts explain their counts

On phones the picker and alert links MUST share a row. The page heading and
picker label MUST remain available to assistive technology. Each phone alert
MUST show a distinct icon and count, with a localized accessible name that
describes the count. Wider compact layouts MUST show the full description.
Each alert MUST retain its existing destination and accessible name
without a detached duplicate count badge. An alert MUST NOT be shown on the
destination it leads to. Zero MUST NOT be presented as a
pending alert, and a failed count query MUST remain distinguishable from zero.

#### Scenario: A Reopen request is pending

- **WHEN** the compact Admin navigation has one or more pending Reopen requests
- **THEN** the alert shows the count and its accessible name describes pending requests with correct singular or plural wording
- **AND** activating it uses the existing Reopen destination

#### Scenario: A count is unavailable

- **WHEN** a compact-navigation count query fails
- **THEN** the alert exposes the unavailable state rather than a fabricated zero

### Requirement: Mobile Admin records retain identity and actions

The Users and Periods surfaces at `/admin?tab=users` and `/admin?tab=periods`
MUST keep record identity, role or period state, and existing row actions
reachable at 375 CSS pixels without clipped meaningful text or document-level
horizontal overflow. Names and long email addresses MUST wrap. The Periods
surface MUST expose the week/date range and existing submission progress.
Any remaining internal horizontal overflow MUST have a visible scroll cue.
Desktop tables MAY retain their existing columns. Responsive presentations
MUST reuse existing action behavior and MUST NOT duplicate accessible DOM IDs.

#### Scenario: A phone reader opens Users

- **WHEN** an administrator opens Users at 360 CSS pixels with 100% or 160% text
- **THEN** the first record starts on the first screen, with name and role above the group
- **AND** long values may wrap and activating the disclosure reveals email, position and actions
- **AND** the desktop table keeps its original columns at 1440 CSS pixels

#### Scenario: An Admin reads mobile Users and Periods

- **WHEN** the Admin opens Users or Periods at 375 CSS pixels
- **THEN** each record's identity and state are readable and its available actions remain reachable
- **AND** moving to 1440 CSS pixels preserves the desktop table information

### Requirement: AI secondary tabs fit the mobile Admin surface

Provider and Features tabs at `/admin?tab=ai` MUST show their complete labels
and readiness counts at 375 CSS pixels. Labels and counts MAY stack within
the existing tab control, while the desktop inline presentation MAY remain.
The shared tab state, deep links, and provider testing and activation gates
MUST remain unchanged.

#### Scenario: An Admin reads AI tab readiness on mobile

- **WHEN** the Admin opens AI at 375 CSS pixels
- **THEN** both tab names and readiness counts are visible without clipping
- **AND** selecting either tab keeps the existing active-panel and deep-link behavior

### Requirement: Admin phone headers keep search and filters together

On a phone, an admin tab header MUST place its search field and the
`Filters (N)` toggle in one row when both fit. If the search field’s 14rem basis,
gap and toggle exceed the available width, the toggle MUST wrap to the next
line without stretching. The open panel MUST appear below the toggle. A user card on a phone MUST NOT render a position
row or placeholder when the stored position is empty; from the `sm` breakpoint
up, the users table MUST keep a dash placeholder in the empty position cell.

#### Scenario: Search and Filters share one phone row

- **WHEN** an admin tab header has room for both search and filters at phone width
- **THEN** the search field and the `Filters (N)` toggle sit in the same row
- **AND** the toggle does not stretch to a full row of its own
- **AND** the opened filter panel appears below them

#### Scenario: The phone cannot fit both controls

- **WHEN** the search basis, gap and toggle exceed the available width
- **THEN** the toggle moves below the search field and its label stays on one line

#### Scenario: User without a position on a phone

- **WHEN** an admin views a phone user card for a user whose position is empty
- **THEN** the card has no position row and no dash placeholder
- **AND** the other labelled card fields remain

#### Scenario: User without a position on desktop

- **WHEN** an admin views the users table from the `sm` breakpoint up for a
  user whose position is empty
- **THEN** the empty position cell is visible and shows a dash placeholder

### Requirement: Users table header stays visible while scrolling

The desktop Users table MUST keep its horizontal scroll inside a scroll area
whose height is capped at 70dvh from the `sm` breakpoint up, and that area MUST
use automatic overflow instead of `overflow-visible`. The header MUST stick
inside that scroll area while the admin scrolls through the list, without
adding a sorting control. The phone record cards MUST keep their
screen-reader-only header treatment without showing a sticky visible header.

#### Scenario: Long users list scrolls

- **WHEN** the admin scrolls a long Users table on a desktop-width screen
- **THEN** the column header row stays at the top of the bounded scroll area
- **AND** the column labels are unchanged and have no sorting controls

#### Scenario: Wide users table keeps bounded scrolling

- **WHEN** the Users table renders from the `sm` breakpoint up
- **THEN** its scroll region caps height at 70dvh and scrolls automatically
- **AND** it does not use `overflow-visible`

#### Scenario: Phone user cards

- **WHEN** the Users table renders at phone width
- **THEN** the column header is visually hidden for screen readers only
- **AND** record cards keep their labelled fields
