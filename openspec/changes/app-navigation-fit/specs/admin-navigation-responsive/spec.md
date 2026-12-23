## MODIFIED Requirements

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

### Requirement: Mobile Admin operational alerts explain their counts

The compact navigation in `AdminTabsMobileSelect` MUST visibly describe a
nonzero pending Reopen count as "1 pending reopen request" or "N pending
reopen requests". Failed-job alerts MUST likewise state what their number
counts. Each alert MUST retain its existing destination and accessible name
without a detached duplicate count badge. An alert MUST NOT be shown on the
destination it leads to. Zero MUST NOT be presented as a
pending alert, and a failed count query MUST remain distinguishable from zero.

#### Scenario: A Reopen request is pending

- **WHEN** the compact Admin navigation has one or more pending Reopen requests
- **THEN** its visible alert states the count and what is pending with correct singular or plural wording
- **AND** activating it uses the existing Reopen destination

#### Scenario: A count is unavailable

- **WHEN** a compact-navigation count query fails
- **THEN** the alert exposes the unavailable state rather than a fabricated zero
