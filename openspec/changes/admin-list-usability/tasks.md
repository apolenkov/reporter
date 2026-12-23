## 1. Specification

- [x] 1.1 Requirements and scenarios in `specs/admin-list-usability/spec.md`.

## 2. Shared pieces

- [x] 2.1 A URL filter hook that reads and writes tab-scoped parameters and ignores unknown values.
- [x] 2.2 Tab header composition with a filter panel on phones and a compact primary action.
- [x] 2.3 One shared row-actions control with Edit, menu items, an optional primary action and neutral archive styling.

## 3. Admin lists

- [x] 3.1 Users: filters in URL, neutral role pill, Edit plus menu actions in a row no taller than 56 px on desktop.
- [x] 3.2 Groups: filter and search in URL, mobile cards, Edit plus menu actions and restore from archive.
- [x] 3.3 Products: filters for unassigned stages, group and lead in URL, visible unassigned notice, one list search, Edit plus menu actions.
- [x] 3.4 Activities: search in URL, lead names in the row, Edit plus menu actions.
- [x] 3.5 Periods: search in URL, labeled primary state action and menu, neutral archive with confirmation and Restore notification, absent unavailable delete, truthful progress tones and open-first order, archive count.
- [x] 3.6 Reminders, Action Log and Jobs: search in URL; Reminders uses the shared row actions.

## 4. Verification

- [x] 4.1 Tests for every new behavior, strict OpenSpec validation, lint, typecheck and formatting on changed files.

## 5. Review follow-up

- [x] 5.1 Reopen requests tab: status filter in the filters row and search and filter in the page address, readable at 360px with 160% text.
- [x] 5.2 Restore from archive accessible names include the record name on products, activities, groups and periods; tests check the names.
- [x] 5.3 Archive and remove confirmations return focus to the row menu button after Cancel and Escape; one test per groups, products, activities and reminders.
- [x] 5.4 URL filter hook drops unfinished optimistic input on any address change; test with a link to the same tab without parameters.
- [x] 5.5 Period archive count is withheld or reads `50+` while another archive page remains.
- [x] 5.6 Tab counter wraps between parts on a phone; filter panel follows the Filters button in markup without CSS order.
- [x] 5.7 Products: no unassigned notice while stage counts load, unassigned filter disabled with an explanation; description no longer mentions an absent search.
- [x] 5.8 Jobs: selected queue lives in the page address.
- [x] 5.9 Group restore is busy during the request and a double click sends one request.
- [x] 5.10 Period archive confirmation label differs from the menu action; New period keeps a 44px target on tablets; self actions follow one documented rule; replace new type assertions with value checks; move the shared Next navigation mock into tests that need it.
- [x] 5.11 Visual review: phone tab headers keep title and action on one row with wrapping counter and full-width search above Filters; Russian admin text hyphenates by syllables; Periods localizes the default week name and keeps custom names; Users table desktop cells align vertically to the middle.
