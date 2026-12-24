# Design

## Where the reason comes from

The sign-in page takes it from two places:

1. `?reason=session-ended`, set when a request of an open page is refused. It is the only
   accepted value; any other is ignored.
2. A mark in `localStorage`. The session provider writes it for a signed-in person, and a
   sign-out that the server accepted removes it (for the plain form see below).

Sign-out is a form the browser can post by itself before the page script is ready, so no
script runs at that moment. The server answers with the sign-in address without `next`; an
ended session always arrives with `next`, so a plain visit that finds no session drops the
mark. The price: after an ended session, a visit to the plain address drops it too.

The mark counts only after `auth.me` has answered without a session. Until then, after an
error and with a live session the sentence stays neutral. With the developer sign-in
`auth.me` answers with the developer session also without a cookie, so there any answer
counts. The price, in development only: a person with a live developer session who opens a
sign-in address with `next` is told that the session ended.

The server side cannot say it: the cookie is already gone, so the proxy sees the same
request as on a first visit. A longer-lived second cookie would need a change of the API
and of sign-out for a sentence on one page.

The mark is a fixed value without personal data and gives no access. Without storage the
page shows the neutral sentence, as on a first visit. The notice is shown only together
with a return address, because its text promises a way back.

## Return address

The address is checked where it is read, both from `?next=` and from the value the tab
remembered. Encoded separators are refused in the path only: a query value may hold them,
as a search text does.

## Risks

The mark belongs to the browser, not to a person. On a shared computer, after somebody's
session ended without sign-out, the next person who opens a protected address is told
"Your session has ended", also at their first sign-in. Accepted: the sentence names nobody,
gives no access and only asks to sign in, and the next sign-out removes the mark. A time
limit would not tell the two people apart inside the limit, and it would hide the reason
from the person who comes back after it.

## Developer sign-in

The main button passes the requested page to `/auth/dev-login`, which checks it again.
The buttons that choose another role still open the home page of that role, which the
chosen role can always see.
