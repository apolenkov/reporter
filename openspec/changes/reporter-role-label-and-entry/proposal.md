## Why

The owner wants the person who fills in the weekly report to be called a Reporter and to enter the week's work without extra switching or clicks: open the report and start typing. The code calls this role `lead`; the role that collects reports stays Head.

## What Changes

- Show the `lead` role as **Reporter** wherever the interface names a role (role picker, admin user list and filters, headings, denial and resume messages).
- Serve the Reporter pages under `/reporter/...`; every `/lead/...` URL permanently redirects to the same `/reporter/...` path with its query, so bookmarks and links keep working. `ROLE_HOME_PATH` for the role becomes `/reporter/report`.
- Open the Reporter's current report ready for entry: no intermediate choice, the first empty This week entry line of the first unit focused, and the main sections expanded.
- Keep the role identifier `lead`, the database enum, identity-provider group mapping, API procedure names and existing `lead-*` specifications unchanged.

## Out of scope

- Renaming the product, packages, images or the GitHub repository.
- Changing the Head role or its pages.

## Impact

Web labels, routing and the report landing state; shared `ROLE_LABEL` and `ROLE_HOME_PATH`; `ui-role-route-access` scenarios that name `/lead/*`; browser tests that open `/lead/...` URLs.
