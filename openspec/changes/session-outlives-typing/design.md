# Design

## Token

Two claims are new. `auth_time` is the second of the real sign-in and `sid` is a
random identifier of that sign-in. Renewal copies both unchanged.

A token issued before this change has neither. Its `iat` counts as the sign-in
time. It can be renewed once, and the new token gets a `sid`. The hash of the old
token is kept in Redis, so a copy of it cannot be renewed a second time.

Ordinary requests read the session as before. The claims are read by a separate
function, used only by renewal and sign-out. It refuses a token whose times are not
positive whole numbers, whose sign-in is later than its issue, whose issue is in the
future beyond a small allowance, or which has only one of the two claims.

## Length of a sign-in

A sign-in lasts one hour, as before this change. The length is one constant,
`SIGN_IN_TTL_HOURS` in `session-token.ts`. A longer sign-in is a separate decision about
access, and only this constant changes with it: the page takes both ends from the server.

While a sign-in is as long as a token, the first renewal already reaches its end. The page
asks once when it is opened, does not ask again and only warns.

## Renewal

`POST /auth/renew` takes no body. The checks run in this order:

| Check                                                              | Answer |
| ------------------------------------------------------------------ | ------ |
| Origin is foreign                                                  | 403    |
| no Origin, and `Sec-Fetch-Site` is not `same-origin`               | 403    |
| no `X-Session-Renew: 1` header                                     | 403    |
| more requests than the limit                                       | 429    |
| no token, a token that fails the checks above, or an ended sign-in | 401    |
| the person is deactivated or removed                               | 401    |
| Redis does not answer                                              | 503    |
| the sign-in was signed out, or the old token was already renewed   | 401    |

No refusal sets a cookie, and every answer carries `Cache-Control: no-store`.

The person is resolved through `resolveHumanSession`, the gate every request passes.
The new token is built from its result: the role, the group and the section come from
the database. Only the fields a token needs are signed, so the group list of a viewer,
the organization and the section of the old token do not get into the new one.

The new token expires at the earlier of now plus one hour and the end of the sign-in,
and the cookie lives as long as the token. The answer is
`{ sessionEndsAt, signInEndsAt }` in milliseconds.

When Redis does not answer, the 503 carries the same two times of the present session, so
the page can still warn.

The signed-out check is the last one before the answer. A sign-out during a renewal could
still be overtaken by the renewed cookie, because two answers may arrive in any order. So
the page signs out under the lock that renewals take: a renewal under way in any tab
answers first, and one that waited finds the cookie cleared. A browser without locks can
lose this race; the session then ends within the hour.

A PDF worker token has another secret and does not pass. The development fallback
identity has no cookie and is not renewed.

## Sign-out

Sign-out records the `sid` in Redis for what is left of the sign-in. The record is
read only at renewal: ordinary requests cost no extra call. When Redis does not answer,
sign-out still clears the cookie, and the failure goes to the log and the metric
without personal data.

## Request limit

Renewal is counted per person and not per address, in a bucket of its own. An office
behind one address does not share it, and it does not touch the sign-in limit. A
request without a valid token is counted by address in the same separate bucket.

## Why an explicit call and not every request

The page polls in the background. If any request renewed the session, a computer left
open would stay signed in until the sign-in ends, however long that is. The page renews
when it is first seen. While the sign-in outlasts the session it then renews at most once
in ten minutes, and only if the person has typed, pressed or scrolled since the last
renewal. A tab opened in the background waits until somebody looks at it. After
a 401 or a 403 the page does not ask again by itself.

In the last five minutes the pause is one minute: after a failed renewal the next
ten-minute turn could come after the end. An open dialog keeps the keyboard inside it, so
the button of the warning cannot be reached from there; the work in the dialog renews
instead, and the focus trap stays as it is.

## Several tabs

The cookie is shared. Tabs renew one at a time through `navigator.locks` and tell each
other the result through `BroadcastChannel`. A tab that hears a result while it waits
for its turn does not renew. Without these browser features a tab works on its own.

## Warning

The message is a `role="status"` region and never takes the focus. It lies above
dialogs, and pressing it does not close them. The time is on the
organization's clock with its zone label, like every other time of day. The page corrects
the server times by the `Date` header, so a computer clock that is a few minutes off does
not hide the warning.

## Risks

- A stolen cookie can be renewed, but only until the sign-in ends, so it lives no longer
  than before. A longer sign-in would lengthen that time. Sign-out, deactivation and the
  end of the sign-in stop the renewal; the Origin check does not,
  because it only stops other sites in a browser. Every renewal is in the audit log.
- The active report is still chosen at sign-in. A person who stays signed in while a
  new week opens gets it in the token after the next sign-in, up to one hour later.
