# admin-list-usability Specification

## Purpose

Keep admin lists readable and predictable: tab headers separate identity from
filters, one shared row-actions control reserves red for permanent deletion,
filters and search live in the page URL, and counts and progress read in calm,
deadline-aware tones.

## Requirements

### Requirement: Tab headers separate identity from filters

An admin tab header MUST keep the title, its counter and the primary action in the first row on a wide screen, and filters with search in the row below. On a phone the title and primary action MUST share the first row, while the counter and description sit below at full width. Counter text MUST wrap inside its pill when the row is too narrow so it never overflows the pill, including at 360 CSS pixels with text scaled to 160%. On a phone the search field and `Filters (N)` button MUST follow the wrapping layout in `admin-navigation-responsive`. The primary action MUST stay compact so the row does not overflow. The filter panel MUST follow the `Filters` button in DOM order so focus order matches what is shown, without depending on CSS order. The Add period action MUST keep a 44px touch target on a tablet.

#### Scenario: A filtered tab renders on a wide screen

- **WHEN** an administrator opens a tab with two or more filters at 1280 to 1920 CSS pixels
- **THEN** the title, counter and primary action share the first row
- **AND** the filters and search share the second row
- **AND** the counter stays on one line

#### Scenario: A filtered tab renders on a phone

- **WHEN** an administrator opens a filtered tab at 390 CSS pixels
- **THEN** the title and primary action share the first row
- **AND** the counter and description sit below at full width
- **AND** the search field grows into the space available beside the `Filters (N)` button when both fit
- **AND** activating the button reveals the filters below that button
- **AND** the filter panel follows the button in DOM order
- **AND** nothing overflows sideways

#### Scenario: A multi-part counter wraps at 360 pixels with large text

- **WHEN** an administrator opens a tab whose counter is long at 360 CSS pixels with 160% text
- **THEN** the counter text wraps inside its pill instead of overflowing it
- **AND** the header does not overflow sideways

### Requirement: Admin periods localize the default week name

An admin period row and its confirmations MUST show the week name through the shared week formatter so an untouched English default such as `Week 52` reads `Неделя 52` in the Russian interface. A period name entered by a person MUST stay unchanged.

#### Scenario: A default period name is shown in Russian

- **WHEN** an administrator opens the Periods tab in Russian and a period has the stored default label `Week 52`
- **THEN** the row shows `Неделя 52`

#### Scenario: A custom period name is shown in Russian

- **WHEN** a period has the stored name `Sprint 12`
- **THEN** the row keeps `Sprint 12`

### Requirement: Admin desktop table rows are vertically centred

On a wide screen the Users table text and row actions MUST align to the middle
of the row, matching the other admin tables. From the `sm` breakpoint up its
cells MUST use 8 px vertical padding so each row measures 49 CSS pixels tall,
within the 48–56 px budget. Phone cards keep their current spacing.

#### Scenario: An administrator views users on a desktop

- **WHEN** the Users table renders at 1440 CSS pixels
- **THEN** every text cell and the actions cell align vertically to the middle of the row
- **AND** every cell uses `sm:py-2` and the row is 49 px tall

#### Scenario: Users render as cards on a phone

- **WHEN** the Users table renders below the `sm` breakpoint
- **THEN** the record card spacing is unchanged

### Requirement: Russian admin text hyphenates by syllables

Russian text in the admin shell MUST hyphenate by syllables instead of breaking at arbitrary letters where it wraps: the role in the header, tab titles such as `Напоминания` and `Периоды`, and period card labels such as `Статус` and `Прогресс`. Where `overflow-wrap: anywhere` is used for Russian text, `hyphens: auto` MUST be enabled as well.

#### Scenario: A narrow phone wraps Russian admin text

- **WHEN** the header role, a tab title or a period card label wraps at 360 CSS pixels with 160% text
- **THEN** the words hyphenate by syllables instead of splitting at arbitrary letters

### Requirement: Row actions share one presentation

The admin lists MUST use one shared row-actions control for the visible Edit button, the `…` menu and an optional primary state action. Edit, the overflow menu, Archive, Restore from archive and Delete MUST look and be named consistently across users, groups, products, activities, periods and reminders. Restore from archive MUST include the name of its record in its accessible name. Archive and restore MUST use neutral styling. Destructive styling MUST be reserved for permanent deletion. An unavailable action MUST NOT be rendered as a disabled control, except the signed-in administrator's own Deactivate and Delete actions that the user identity rule requires to stay disabled with an explanation. A restore request MUST be busy while in flight and MUST send only once on a double click. Closing an archive or remove confirmation with Cancel or Escape MUST return focus to the menu button of the row.

#### Scenario: A user row renders on desktop

- **WHEN** an administrator views the Users list at 1440 CSS pixels
- **THEN** each row shows the Edit button and the `…` menu
- **AND** deactivation, activation and deletion live in the menu
- **AND** the row stays between 48 and 56 CSS pixels tall

#### Scenario: Actions read the same across tabs

- **WHEN** an administrator compares the row actions of users, groups, products, activities, periods and reminders
- **THEN** Edit, the overflow trigger and archive or restore actions share their labels and styling
- **AND** only permanent deletion uses the destructive treatment

#### Scenario: Restoring a record names it

- **WHEN** an administrator views an archived product, activity, group or period
- **THEN** its Restore from archive button includes the record name or period range in its accessible name

#### Scenario: Archive and remove confirmations return focus

- **WHEN** an administrator opens a row's archive or remove confirmation from the row menu and closes it with Cancel or Escape
- **THEN** focus returns to the menu button of that row

#### Scenario: A restore is busy

- **WHEN** an administrator activates Restore from archive on an archived group, product or activity
- **THEN** that button, and no other row's button, reports a busy state while the request runs
- **AND** a second activation does not send another request

### Requirement: Period rows lead with their state action

A period row MUST expose its state action as a labeled button: Publish for an open period, Reopen for a reopenable published period, and Restore from archive for an archived period. Other period actions MUST live in the labeled overflow menu. A period deletion that is not allowed MUST NOT be rendered. Archiving a period MUST ask for confirmation with a confirmation label that uses a different verb than the menu action, before the mutation runs, and its success notification MUST offer Restore. The archive header MUST show the loaded count only when every archive page has loaded; while another page remains it MUST withhold the number or show it as `50+`.

#### Scenario: An open period offers publish

- **WHEN** an administrator views an open period
- **THEN** the row shows a labeled Publish button
- **AND** edit, archive and delete actions are available from the overflow menu

#### Scenario: Archiving asks first and offers restore

- **WHEN** an administrator chooses Archive for a period and confirms
- **THEN** the archive request runs only after confirmation
- **AND** the confirmation button wording differs from the menu action
- **AND** the success notification offers Restore, which calls the unarchive mutation

#### Scenario: The archive header is still loading pages

- **WHEN** the archive has loaded one page and another page remains
- **THEN** the archive header does not state an exact total and shows `50+` or no number

#### Scenario: Deleting a published period is not offered

- **WHEN** an administrator opens the menu of a published or archived period
- **THEN** no delete action is rendered

### Requirement: Pinned Actions column stays visible on wide admin tables

The Users, Periods and Action Log tables at the `sm` breakpoint and above,
including 768 px, MUST keep their last Actions column pinned to the right edge
while the table scrolls sideways. The shared `packages/ui` table primitive
MUST provide that pinned cell and heading treatment instead of copied classes:
an opaque cell background that stays opaque on row hover and while the row menu
is open, and a left edge line that stays with the pinned cell while the table
scrolls (an inset shadow in the border colour, because a collapsed cell border
is left behind). With a sticky header, the pinned corner heading
MUST stack above the other heading cells and the pinned body cells. Row menus
and focus rings MUST NOT be clipped by the pinned cell. The Periods deadline
value MUST stay on one line from `sm` up instead of wrapping into several
lines. Phone cards keep their layout.

#### Scenario: An administrator opens a wide table at 768 px

- **WHEN** the Users, Periods or Action Log table renders at 768 CSS pixels
- **THEN** the last Actions heading and cells are pinned to the right during horizontal scroll
- **AND** their background is opaque on hover and with the row menu open
- **AND** a left edge line separates the pinned column and moves with it

#### Scenario: The sticky heading meets the pinned column

- **WHEN** the Users table with its sticky header scrolls both vertically and sideways
- **THEN** the pinned corner heading stays above the other heading cells and the pinned body cells

#### Scenario: A period deadline is shown on a wide table

- **WHEN** a Period row renders from `sm` up
- **THEN** its deadline stays on one line

#### Scenario: A row menu opens from the pinned column

- **WHEN** an administrator opens the overflow menu or focuses a button in the pinned column
- **THEN** the menu and the focus ring are fully visible

#### Scenario: Content inside a cell reacts to hover

- **WHEN** a cell holds its own hover group
- **THEN** hovering elsewhere in the row does not trigger it, because the row group of the table primitive is named

### Requirement: Groups are cards on phones

The Groups list MUST present each group as a card on a phone, like users and periods. A card MUST show the group name, description, leader, status and actions without horizontal clipping.

#### Scenario: An administrator reads groups at phone width

- **WHEN** an administrator opens Groups at 375 CSS pixels
- **THEN** each group is rendered as a stacked card with labeled fields
- **AND** its actions remain reachable without sideways scrolling

### Requirement: Period progress reflects the deadline

A scheduled period's progress MUST use a neutral tone and read "Not started". Progress MUST stay neutral before the last day of the deadline, use an amber warning tone during the final 24 hours before the deadline, use a red tone only after the deadline, and use a success tone once everyone has submitted. An open period MUST be listed before other active periods. Within each group, and among loaded archive rows, periods MUST be ordered by descending start date, including across year boundaries. The archive header MUST show the loaded archived period count and MUST NOT repeat a state legend.

#### Scenario: A scheduled period is not started

- **WHEN** an administrator views a scheduled period
- **THEN** its progress reads "Not started" in a neutral tone

#### Scenario: An open period approaches and passes its deadline

- **GIVEN** an open period has not had every section submitted
- **WHEN** more than 24 hours remain before its deadline
- **THEN** progress is neutral
- **WHEN** at most 24 hours remain before its deadline
- **THEN** progress is amber
- **WHEN** the deadline has passed
- **THEN** progress is red

#### Scenario: A full submission is complete

- **WHEN** every expected section has submitted before the deadline
- **THEN** progress uses the success tone

#### Scenario: The open period sorts first

- **WHEN** active periods contain an open period after scheduled or published periods
- **THEN** the open period renders first

#### Scenario: The archive header shows its count

- **WHEN** the archive has one loaded period
- **THEN** the archive header shows the count in place of the bare state label
- **AND** the active section does not repeat the state legend

### Requirement: Role pills are neutral

Admin user role pills MUST use neutral styling and identify the role by text. No role pill may reuse a report status color.

#### Scenario: Roles render in the users list

- **WHEN** an administrator views users with every role
- **THEN** each role pill uses the neutral muted tokens
- **AND** its text names the role

### Requirement: Products expose unassigned stages and useful filters

Each active product row MUST show a noticeable but non-alarming `Not assigned: N stages` notice when unassigned stages remain, and a muted confirmation when every stage is assigned. While stage counts are loading the row MUST NOT show that notice and the unassigned-stage filter MUST be unavailable with an explanation. The Products list MUST filter by unassigned stages, owning group and lead, in addition to local name search. The second report-search field MUST NOT render inside the Products list header and the description MUST NOT refer to a search that is not on the screen.

#### Scenario: A product has unassigned stages

- **WHEN** a product has fewer assigned stages than the stage catalogue
- **THEN** its row shows the `Not assigned: N stages` notice in a non-destructive warning tone

#### Scenario: A product is fully assigned

- **WHEN** every stage of a product has an assignee
- **THEN** its row shows the muted complete confirmation instead of the warning

#### Scenario: An administrator filters products

- **WHEN** the administrator turns on the unassigned filter, picks a group and picks a lead
- **THEN** only products with an unassigned stage, that owning group and that lead remain
- **AND** the list header shows one local search field

#### Scenario: Stage counts are still loading

- **WHEN** the stage counts have not loaded yet
- **THEN** no product row shows the unassigned-stage notice
- **AND** the unassigned-stage filter is unavailable and explains why
- **AND** the description does not mention a search that is not on the screen

### Requirement: Activity rows name their leads

An activity row MUST show the assigned lead's name, adding the remaining count when several leads are attached, and MUST show a noticeable "No lead" notice when none is attached. Product and activity metadata MUST sit under the title on a phone and their actions MUST occupy a row of their own.

#### Scenario: An activity has several leads

- **WHEN** an activity has three assigned leads
- **THEN** its row shows the first lead's name followed by `+2`

#### Scenario: An activity has no lead

- **WHEN** an activity has no assigned lead
- **THEN** its row shows a noticeable `No lead` notice

### Requirement: Admin filters stay in page URLs

Admin tab filters and searches MUST be stored in tab-scoped page URL parameters, including the Reopen requests status filter and search and the selected Jobs queue. Reloading or opening the shared link MUST restore them, and switching to another admin tab MUST NOT apply or display filters from a different tab. Unknown or repeated values from the address MUST be ignored and fall back to their defaults. Any change of the address MUST discard unfinished optimistic local input instead of restoring it later.

#### Scenario: A filtered users link is reopened

- **WHEN** an administrator sets a role filter and search for users
- **THEN** the address contains those values
- **AND** reopening the address restores the same filtered list

#### Scenario: An unknown filter value is present

- **WHEN** the address carries an unknown role value
- **THEN** the list uses the default role filter

#### Scenario: Another tab is opened

- **WHEN** an administrator switches from filtered users to products
- **THEN** the products tab ignores the users parameters
- **AND** the tab link does not carry them

#### Scenario: A link changes the address while input was typed

- **WHEN** the administrator has typed in a tab field and follows a link back to the same tab without parameters
- **THEN** the field is empty and shows the address value

#### Scenario: Reopen requests and Jobs selection survive a reload

- **WHEN** an administrator sets a Reopen requests status or search, or picks a Jobs queue
- **THEN** the address contains the tab-scoped value
- **AND** opening that address restores the same selection and list

### Requirement: Red marks only irreversible, overdue and error states

Red MUST be reserved for irreversible actions, overdue states and errors. The
pending Reopen tab counter MUST use neutral styling both on the wide tab and in
the phone alert links; the `rejected` status label on a reopen request card
MUST be neutral. The Jobs failure counter, Action Log error markings and an
overdue incomplete submission from the previous week MUST remain red. Meaning
MUST NOT rely on color alone: the visible label or screen-reader text MUST
continue to name the state.

#### Scenario: The Reopen tab shows pending requests

- **WHEN** pending reopen requests are counted on the wide tab or in a phone alert link
- **THEN** the counter uses neutral styling
- **AND** its accessible label still states the pending request count

#### Scenario: A reopen request is rejected

- **WHEN** a card shows a human-rejected request
- **THEN** its status label uses neutral styling and still reads Rejected

#### Scenario: Error and overdue signals stay red

- **WHEN** failed jobs, failed action log events or an overdue incomplete previous-week submission are shown
- **THEN** their error or overdue marking keeps the red treatment

### Requirement: A pending count that failed to load is marked as an error

The pending reopen requests badge MUST use the error colour when its count could
not be loaded, and MUST stay neutral when it shows a number.

#### Scenario: The count request fails

- **WHEN** the pending reopen count cannot be loaded
- **THEN** the badge shows its unavailable mark in the error colour

#### Scenario: The count loaded

- **WHEN** there are pending reopen requests
- **THEN** the badge shows their number in the neutral tone
