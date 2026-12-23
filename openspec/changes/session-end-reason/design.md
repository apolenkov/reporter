# Design

## Where the reason comes from

The sign-in page takes it from two places:

1. `?reason=session-ended`, set when a request of an open page is refused. It is the only
   accepted value; any other is ignored.
2. A mark in `localStorage`. The session provider writes it for a signed-in person, and a
   sign-out that the server accepted removes it.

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

## Developer sign-in

The main button passes the requested page to `/auth/dev-login`, which checks it again.
The buttons that choose another role still open the home page of that role, which the
chosen role can always see.
