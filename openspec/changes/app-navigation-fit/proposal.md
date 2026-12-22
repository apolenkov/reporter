## Why

The header does not fit. The full menu appears at 640px but needs about 840px, so tablets and a 200% zoom lose it. On a 320px phone the role slides under the language switcher. The product name is absent and the way home hides behind initials. 26 of 35 screens share one browser title, so tabs, history and screen readers cannot tell them apart. The Admin area lists 11 sections without groups and repeats "Periods" and "Reminders" inside Settings.

## What Changes

- The full menu appears from 80rem. Below it the header keeps the product name, the short user name, the role and one Menu button; the menu holds the full identity, the pages, the language and Sign out. The width is in rem, so larger text switches to the menu earlier.
- The product name links home. The role stands before the department, so the department is what gets cut.
- The menu lists the home page of the role first, and Feedback gets an icon.
- A report that a viewer opened from History lights History; one opened from Status lights Status. The breadcrumb names History as the menu does.
- Every page and Admin section has its own title.
- Admin sections form three groups. The compact picker is a menu, so arrow keys no longer change the page. An alert is hidden on the section it leads to.
- Settings sections are called "Period rules" and "Timezone".
- Short pages no longer scroll by the height of the header.

## Non-goals

- The sign-in page, the period in report titles on the server, one address for a published head report.

## Impact

`apps/web/src/shared/ui/navigation`, `features/admin`, page files under `app`, dictionaries. No API, schema, dependency or data change.
