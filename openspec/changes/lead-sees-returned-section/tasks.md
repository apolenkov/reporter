## 1. Requirements

- [x] 1.1 Delta specs for the returned-section notice and reminder email navigation.

## 2. Shared and API

- [x] 2.1 Escalation reminder payload carries the head queue URL and one section URL per late lead, built from the same base URL and report route as the deadline email.
- [x] 2.2 Both reminder emails use the brand green button, stay readable at 390 px and in a dark mail theme, escape names and addresses, and keep links in the plain-text part.

## 3. Web

- [x] 3.1 The lead report navigation item shows a typed mark with an icon, count and accessible word derived from the existing active-section query; it disappears after resubmission.
- [x] 3.2 The lead report page shows the return reason without expanding and links to the record note; the head request-changes hint says the lead sees it when opening the report.
- [x] 3.3 Offline Approve and reopen response decisions say the action waits for the connection, using the existing online signal.

## 4. Verification

- [x] 4.1 Run the changed web and API unit suites, both typechecks, eslint on changed files, prettier and `openspec validate lead-sees-returned-section --strict`.
