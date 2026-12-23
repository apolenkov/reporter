## Why

A section returned for changes is easy to miss: the lead learns about it only by opening the report, the head's request-changes window does not say that the lead has to open the report, and the escalation digest for the head carries no links. When the connection is lost, approval and reopen decisions look frozen instead of explaining that they wait for the connection.

## What Changes

- The lead's report item in the navigation carries a visible mark with an icon, a count and an accessible word while the section in the open period has a current return verdict. The mark disappears after the section is submitted again.
- On the lead's report page the return reason is shown without opening a disclosure, with a link to the record note beside it.
- The request-changes window tells the head that the lead sees the note when they open the report themselves; no letter to the lead is promised.
- The escalation email has an "Open the queue" button to the head dashboard and a section link for each late lead. Both reminder emails use the product's brand green for their buttons, stay readable at 390 px and in a dark mail theme, and keep links in their plain-text part. Names and addresses are escaped.
- Without a connection, the Approve verdict action and the reopen response decisions explain that the action waits for the connection, using the existing online signal.

## Non-goals

- A new letter to the lead about a returned section: a separate change with its own sending decision.
- Changes to roles, access rules, review permissions or tRPC procedures.
- Any new connectivity signal.

## Impact

- Specs: `returned-section-notice`, `reliable-reminder-delivery`.
- Web: navigation, lead review feedback, review verdict control, reopen response form and dictionaries.
- API: reminder escalation payload, scheduler URL building and email renderer.
