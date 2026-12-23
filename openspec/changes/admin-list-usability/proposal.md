## Why

Admin lists read as a stack of chrome: the title and counter are squeezed by filters, actions hide behind unlabeled icons, archive and delete look equally dangerous, and filters disappear on refresh. The same actions look and read differently from one tab to the next.

## What Changes

- Tab headers keep the title, the primary action and a counter in the first row on a wide screen; filters and search sit in the row below. On a phone the title and primary action share the first row while the counter and description sit below at full width, the counter wraps inside its pill, the search field takes the full width and the `Filters (N)` button sits below it with the filter panel following in DOM order. The primary header action stays compact on a phone and the New period action keeps a 44px target on a tablet.
- One shared row-actions control renders the visible Edit button, the `…` menu and an optional primary state action. Archive and restore actions use the same labels and neutral treatment everywhere, restore names its record, and a restore request runs once while busy. Red marks permanent deletion only. Unavailable actions are not rendered, except the signed-in administrator's own Deactivate and Delete actions that the user identity rule keeps disabled with an explanation.
- A period row's state action is a labeled button; its other state actions live in the labeled `…` menu; a deletion that is not available is not rendered. Archiving a period asks for confirmation with a verb distinct from the menu action and its success notification offers Restore. The archive header withholds the count or shows `50+` while another page is available.
- Admin groups render as cards on phones, matching users and periods.
- Scheduled period progress reads "Not started" in a neutral tone. Partial progress is neutral until the last day before the deadline, amber during the last day and red only after the deadline. An open period is listed first.
- User role pills use neutral tokens; text names the role.
- Products show a noticeable but non-alarming unassigned-stage notice once stage counts load, can be filtered by unassigned stages, owning group and lead, and keep one list search. While stage counts load the notice is absent and the unassigned filter is unavailable with an explanation. The second report-search field is removed from the list header and the description no longer points to a search that is not on the screen.
- Activity rows name their assigned leads (the first name plus the remaining count); a missing lead stays visible as a notice.
- Filters and search of admin tabs live in tab-scoped page URL parameters, including the Reopen requests status filter and the Jobs queue. Reload and shared links restore them, unknown values are ignored, switching tabs does not carry filters to another tab, and an external address change drops unfinished local input.
- Archive and remove confirmations return focus to the row menu button after Cancel or Escape on groups, products, activities and reminders.
- Visual review fixes: phone tab headers put title and action on one row with counter and description below; counter text wraps inside its pill; phone search is full width with Filters below; Russian admin text hyphenates by syllables; admin periods localize the default week name while keeping custom names; Users table desktop cells align to the middle of the row.

## Non-goals

- Concurrent edit protection for two administrators.
- Server, API, schema or database changes.
- Product sorting and a seven-cell stage grid.
- Changing permissions or lifecycle transitions.

## Impact

Admin, period and review list surfaces, shared row-actions, tab-header and URL-filter components, admin/period dictionaries and their tests. Test setup no longer supplies a global Next navigation mock; tests that need one keep it locally.
