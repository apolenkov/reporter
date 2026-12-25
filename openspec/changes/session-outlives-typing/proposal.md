# Warn before a session ends

## Why

A session lives exactly one hour from sign-in, and nothing says when it ends. A lead
who fills in a report for longer is sent to the sign-in page by the next autosave,
and text that was not saved yet is lost.

All tabs share one cookie. After a new sign-in in one tab another tab still holds the
text typed before, and may send it under the new person or the new rights.

## What Changes

- A sign-in still lasts one hour. Renewal never moves its end; a page learns that
  end from the answer.
- Five minutes before the end a message above the page names the time and asks to
  save and sign in again.
- The length of a sign-in is one constant. When it is longer than a token, work on the
  page renews the session until the sign-in ends, and the message offers to go on.
- Sign-out ends the renewal: a token copied before it lives out its hour at most
  and cannot be renewed.
- Renewal has its own request limit, so it never uses up the limit of sign-in.
- Typed text stays in a tab and is used again only by the same person with the same
  rights. When the person or any right changes (role, group, section, stage
  assignment, viewer access, activity, authorship), the tab drops all typed input and
  its private cache by reloading. Nothing is kept record by record.
- The server refuses a request of a tab that was opened under other access, before the
  request is processed.

## Out of scope

- A sign-in longer than one hour. It is a separate decision about access.
- A sign-in dialog above the page after the session has ended. The next request
  still leads to the sign-in page, as today.
- Holding requests while the person signs in and sending them again afterwards.
- Deleting or hiding drafts already saved on the server when rights change. They are
  read under the current rights, as `lead-retained-incomplete-records` requires.
- Unsaved text of a tab whose own request was answered with 401: it goes to the sign-in
  page, as today.
- Typed text is not written to browser storage, so nothing private stays on a
  shared computer after the tab is closed.
- Ending a copied token before its own hour is over.

## Impact

- Specs: `jwt-session-integrity` (one changed and three added requirements), new
  `session-continuity`, `lead-retained-incomplete-records` (one changed requirement).
- Code: `apps/api/src/modules/auth`, the revocation service, the request limits
  and the audit log; the tRPC context and protected procedures;
  `apps/web/src/shared/lib/auth`, `shared/lib/trpc` and one shared message.
- `auth.me` gets two optional fields, `accessMark` and `ownSectionIds`, and is not
  stored by caches. Neither field goes into the token.
