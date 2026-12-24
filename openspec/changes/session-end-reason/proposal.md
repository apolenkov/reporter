# Say why sign-in is asked after a session has ended

## Why

A session cookie leaves the browser together with the session. A person who reloads a page
or opens a link afterwards is sent to the sign-in page by the server side, which cannot
tell this from a first visit, so the page does not say that the session ended. Only a
request refused while the page is open says it. The developer sign-in also opens the home
page of the role instead of the page the person asked for.

## What Changes

- The browser remembers that somebody was signed in until they press sign-out, or until the
  sign-in address is opened without a return address and there is no session. With that mark
  the sign-in page says that the session ended.
- The developer sign-in button leads back to the requested page.
- The way back is stricter: only a path of the application that starts with one slash,
  without an encoded slash, backslash or percent sign.

## Out of scope

- Keeping or restoring text typed in a report.
- Renewing a session and warning before its end.
- Roles and access rules: a page the person may not see still refuses them.

## Impact

- Specs: new `sign-in-return`.
- Code: the sign-in page, the session provider, sign-out and the check of the return
  address in `apps/web`; the redirect check of the developer sign-in in `apps/api`.
- No new interface texts.
