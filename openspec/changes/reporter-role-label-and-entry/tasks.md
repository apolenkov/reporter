## 1. Decisions

- [x] 1.1 Record the coordinator's choice of depth, label and repository name in TASK-1013. Repository rename stays out of this change.

## 2. Labels

- [x] 2.1 Fail tests first: role picker, resume message, admin filter and edit dialog read Reporter. Then change `ROLE_LABEL.lead` and the remaining visible "Lead" strings that name the role; keep "Lead" where it names something else only after checking each match.

## 3. Routes

- [x] 3.1 Fail tests first: a `/lead/...` request redirects permanently to `/reporter/...` with its query; role gates match on `/reporter/...`. Move the route segment, add the redirect, change `ROLE_HOME_PATH.lead`, and update links, E2E URLs and the `ui-role-route-access` scenarios.

## 4. Landing ready to type

- [x] 4.1 Fail tests first for focus on the first empty This week entry line, expansion of units that need work, and no focus move on a read-only report. Implement in the report landing.
- [x] 4.2 Add a browser test that counts pointer clicks from sign-in to a saved item (at most two) at 1280 and 375 px.

## 5. Acceptance

- [ ] 5.1 Six root gates, `openspec validate reporter-role-label-and-entry --strict`, CI on the final SHA, independent review of the diff, and captures at 1280 and 375 px of the role picker and the landing state.
