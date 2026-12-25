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
| `X-Access-Mark` is missing or is not the person's present mark     | 412    |
| Redis does not answer                                              | 503    |
| the sign-in was signed out, or the old token was already renewed   | 401    |

No refusal sets a cookie, and every answer carries `Cache-Control: no-store`. The mark is
compared before `claimSingleRenewal` (`session-renewal.routes.ts:87-94,151`), so a 412
does not use up the one renewal of an older token. A 401 here does not mean that there is
no session: an older token already renewed gets it too.

The person is resolved through `resolveHumanSession`, the gate every request passes.
The new token is built from its result: the role, the group and the section come from
the database; the section is the person's own one in the report chosen at sign-in
(`session-renewal.routes.ts:82-85`, `lib/dev-auth-fence/human-session.ts:47-51`). Only the fields a token needs are signed, so the group list of a viewer,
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
a 401 or a 403 the page does not ask again by itself; for the one case where a 401 is
followed by an ask on focus see the warning below.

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

When the sign-in itself ends, the message holds a link to `/?stay=1` that opens in a new
tab (`target="_blank"`, `rel="noopener"`). With `stay=1` the sign-in page does not send
a person with a live session back and shows the sign-in button
(`app/login-page-roles/login-page.client.tsx:78-85,262`,
`app/login-page-controls.tsx:97-121`). The new sign-in replaces the cookie, the new tab
renews on opening and the other tabs take the new end from it, so their warning goes and
their text stays. The texts of `site.sessionEnd` in `i18n/messages` become:

| Key          | English                                                                        | Russian                                                                                          |
| ------------ | ------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------ |
| `signIn`     | Your sign-in ends at {time}. Save, and sign in again in a new tab before then. | Вход закончится в {time}. Сохраните набранное и до этого времени войдите заново в новой вкладке. |
| `signInLink` | Sign in in a new tab                                                           | Войти в новой вкладке                                                                            |

The sign-in route does not refuse a live session
(`modules/auth/auth.routes.ts:250-258`), and nothing signs out on the way.

A tab may miss the new end: there is no `BroadcastChannel`, or the new tab was closed
before it renewed. So after a tab has shown the warning, or its known end has passed, it
also asks for renewal when it becomes visible or gets focus, at most once a minute. The
answer for the same mark carries the new ends; the warning is replaced by one for the new
end. This is the one exception to not asking once the session lasts to the end of the
sign-in.

After a renewal answered 401 while `auth.me` keeps the same mark, this exception has
priority over the final refusal: timers and activity no longer ask (today
`session-keeper.ts:100-101`), but becoming visible or focused asks, at most once a
minute, also when the end is not known yet. A 403 is final: the tab never asks again by
itself. So the renewal outcome tells 401 and 403 apart
(`session-continuity/renewal-request.ts:10`).

If the sign-in opens a new week, it also creates a new own section, and the old tab drops
its text as for any change of the mark.

## Access mark

A tab holds typed text in memory only: form drafts, autosave queues, comment drafts,
the query and mutation caches. The text may be used again only under the access it was
typed under. A person who signs in again in another tab with the same rights finds the
first tab as it was, and its autosave goes on. The strict rule is: in doubt, drop all.

The server computes `accessMark`, a SHA-256 over

- the user id, the role and the reporting group;
- the sorted viewer grants with their `canReview` flag;
- the sorted stage assignments;
- the sorted ids of the products the person leads (`Project.leadId`) and of the
  activities the person leads (`ProjectActivityLead`, `prisma/models/catalog.prisma`);
- the sorted ids of the report sections the person authors.

It is built in the read call every request already makes (`readLiveAccess`,
`modules/auth/saml/session-deactivation.ts:85-100`), from the database and never from the
token. That read now selects all authored section ids and takes the section of the active
report from them (`session-deactivation.ts:49-57`). Names are not part of the mark:
renaming a group or a person changes nothing. Activity needs no field: an inactive person
has no session (`session-deactivation.ts:95-98`). The role carries the right to author,
the section ids carry authorship of each section. `activeReportSectionId` of the session
is a pointer and not a right; private reads check authorship.

Sections are created at sign-in and by the carry-over of a new week, not by opening a
page (`modules/report-sections/application/ensure-lead-section.ts:86-107`,
`modules/carry-over/auto-carry-over.ts:212`). So a new own section reloads the open tabs
of its author once. This is accepted: telling a new section from a transferred one is not
worth a second mechanism.

Accepted exception: a right taken away and given back between two observations leaves
the same mark and is not seen. The text is then used under the same rights it was typed
under, so the rule "same person, same rights" holds. No change counter is added.

`userSessionSchema` gets the field as optional, so the server-side decoder of `auth.me`
keeps it (`packages/shared/src/schemas/auth/auth.ts:42-63`). `sessionClaimsSchema` omits
it (`session-token.ts:37-41`), so renewal does not sign it.

## Requests of a tab under other access

The client cannot close the race alone: a focus refetch or an autosave timer may run
with the new cookie before `auth.me` has answered (`query-client.ts:24`,
`use-lead-form-autosave.ts:99-105`). So the server decides, and no protected request
leaves a document before it knows its mark.

1. The first `auth.me` answer with a session that a document observes fixes the mark of
   that document. The answer may come from the network or from the server render: the
   hydrated data alone fixes the mark and releases the held operations, because a fresh
   answer is not asked again. The layout's dehydrated answer is in the cache before a page
   boundary compares its owner mark, so server rendering is not delayed. A mounted session
   provider still asks `auth.me` once (`refetchOnMount: "always"`), so a change between the
   render and the start of the page is seen without waiting for another trigger. The mark
   never changes while the document lives.
2. Until `auth.me` has answered for the first time, the transport holds every
   protected operation; public ones (`auth.*`, `org.getPublic`, the development ones) go.
   With no session the held ones go without a header and get 401. When the first
   `auth.me` fails, the held ones fail with it and are asked again on retry.
3. Every request then sends the mark as `X-Access-Mark`, renewal included. Renewal is
   not a tRPC operation, so it waits for the mark by itself: it starts only under an
   authenticated session (`shared/ui/auth-runtime/session-end-notice.tsx:99`), and the
   mark is fixed before that session reaches the children.
4. Server rendering does the same: it asks `auth.me` first and sends that mark with its
   prefetches (`shared/server/query/server-query-context.ts`). Its data enters the
   browser cache only when the mark of the answer it came with equals the document mark.
   Data without an owner mark is not hydrated; another mark is a change
   (`shared/lib/query/server-hydration-boundary.tsx:58-80` compares only the user id).
5. A protected procedure compares the header with the mark of the present session after
   authentication, before the role check and before the input is read or anything is
   written. Today a role middleware takes the place of `isAuthed`
   (`infrastructure/trpc/trpc/trpc.middleware.ts:225-232,276-284`), so the chain is
   rebuilt: metrics, logging, `isAuthed`, the mark check, the role middleware if the
   procedure has one, `pdfExportGuard`, mutation audit. `buildProtectedProcedure` takes
   the role middleware as an optional addition and always starts with `isAuthed`. A
   changed role then answers 412 and not 403, a request without a session stays 401, and
   the audit of a denied role stays in the role middleware. For a cookie session with a
   mark, every query and mutation over HTTP without the same mark is refused with
   `PRECONDITION_FAILED` (412) and a fixed message. A session without a mark (PDF worker,
   development identity) passes without a header and is refused with one.
6. No session stays 401. `auth.me` and other public procedures are not checked.

The refusal carries the machine reason `data.reason = "ACCESS_CHANGED"` (renewal: the same
field in its body). The client recognizes it by that reason, not by the message text or
the HTTP status, which a batch can mix; another `PRECONDITION_FAILED` drops nothing. The
client shows its own Russian or English text. A tab loaded before this change runs the old code:
its requests are refused and it shows the server's message, which asks to reload the page.

The REST routes under `/api/v1` are a development tool that is not mounted in production
(`bootstrap/api-ingress.ts:51`); the PDF download only reads and authorizes live.

## When a tab drops what it holds

The tab drops everything, at once, on any of these:

- `auth.me` answers with no session, another `userId` or another `accessMark`;
- a tRPC request or a renewal answers 412 for changed access;
- server data of a navigation carries another owner mark;
- another tab announces another mark or a sign-out on the `BroadcastChannel`
  `weeklyreport:access`. The tab does not wait for `auth.me`, which might fail. A tab
  announces its mark when it fixes it, and announces the sign-out after `/auth/logout`
  has succeeded (`shared/lib/auth/logout-then-redirect.ts:33-36`). A tab that drops
  because there is no session announces that too; a tab that hears it asks `auth.me`
  and does not drop at once, since a new sign-in may have just happened.

A 401 of a tRPC request or of a renewal is not enough by itself: one request may have left
with a cookie that a new sign-in has replaced meanwhile. After the first 401:

1. The handler neither navigates nor drops. It asks the provider for a new `auth.me`; a
   request already under way is cancelled, so the answer is newer than the 401.
2. The refused operation fails as usual. Its text stays in the tab, an autosave shows its
   error and can be retried, and every further request is still checked by the server.
3. `auth.me` with the same mark: nothing is dropped. With no session or another mark: the
   tab drops everything. When `auth.me` fails, this is not an observation, and the next
   one decides.

Two places turn a 401 into a loss today and change with this rule:

- A record save takes every 4xx as settled, so recovery goes to `reconciliation` and the
  attempt cannot be repeated (`lead-form-write-port.trpc-adapter.ts:49-51`,
  `autosave-recovery.ts:107,117`). A 401 is refused before any write: the adapter makes it
  `ambiguous`, and the same attempt stays repeatable.
- A 401 of the discussion read counts as denied access and drops the typed reply
  (`use-item-reply-composer.ts:15,137-139`). `UNAUTHORIZED` leaves the denied codes: the
  read is shown as stale and the reply stays. `FORBIDDEN` and an unavailable discussion
  drop it as today; a lost session drops the whole page.

A deactivated person, an ended or expired sign-in and a sign-out answer `auth.me` with no
session, so they still drop.

A document without a mark (nobody signed in yet, development identity) has nothing to
drop: a 401 there behaves as today. A 412 there means that somebody signed in after the
document asked, and it reloads.

So that a change is seen early, the tab asks for `auth.me`, even when the cached answer
is fresh (the default waits 30 seconds, `query-constants.ts`), on `visibilitychange` to
visible, on window `focus` (two windows side by side stay visible), on `pageshow` (the
back/forward cache) and after a mutation refused with 403 or 404. The default of the query
library listens to the first only. The channel only makes the reaction faster; the server
checks do not depend on it.

The redirect handler (`shared/lib/trpc/trpc.ts:53-77`) no longer navigates while the
session provider is mounted and has a mark; it tells the provider. During an explicit
sign-out it behaves as today. Then, in this order:

1. The provider stops rendering its children and shows the notice it has today
   (`session-provider.tsx:183`). This disposes the autosave engines, which cancels their
   timers and sends nothing (`autosave-live-state.ts:204-211`), and removes the "leave
   the page?" guards, so the person cannot stay with the old text. Comment drafts are
   state under the provider and go with it
   (`features/review/ui/comments/record-comment-drafts.tsx:81-93`). The decision is
   latched: a later answer equal to the old one does not undo it.
2. An effect of that notice removes the stored PDF job ids from `sessionStorage`
   (`features/pdf-export/ui/pdf-export-job/pdf-export-job-storage.ts`), cancels and
   clears the query client with its mutation cache, so nothing private waits in memory if
   the navigation hangs, and leaves the
   document: with no session or a heard sign-out it goes to
   `/?next=…&reason=session-ended`, otherwise it reloads.

An explicit sign-out in the same tab does not pass through the provider, and a tab does
not hear its own channel. So `logout-then-redirect.ts` removes the stored job ids after
a successful sign-out. A stored job also carries the mark it was started under; one read
under another mark is removed, which covers a tab that left by the address bar.

Leaving the document destroys everything held in memory: component and module stores,
the query and mutation caches and the callbacks of requests still in flight, so a late
answer cannot bring old data back. It does not clear browser storage. The only entry
tied to the person's work is the PDF job id, removed in step 2. The return path, the
signed-in mark, the development role hint and the record visibility preference hold no
typed text and stay.

No list of single caches is kept: the whole client is cleared, on one path for every kind
of change.
After the reload the server returns what the current rights allow. The first observation
of a document is not a change; the existing removal of private queries found there stays
(`use-private-draft-cache-boundary.ts:41-55`). `clearAccountCache` and keeping complete
history in place (`private-draft-cache.ts:46-76`), used only by that boundary, are no
longer needed.

A failed `auth.me` alone is not an observation: the page and its input stay, and every
write is still checked by the server.

The supported way to keep unsaved text over the end of a sign-in is the link of the
warning: sign in again in a new tab before the end. A sign-in finished after the end comes
too late when the old tab has already seen that there is no session; then, and after a
sign-out, the text is dropped, also for the same person.

## Server drafts

Drafts saved on the server are not deleted or hidden when rights change. A person who is
moved to another group still reads their own old drafts and their comments, and a person
who gets an authoring role back sees them again. Every write keeps its own live checks.
This is the accepted behavior of `lead-retained-incomplete-records`.

## Direct callers of the API

Callers that reach protected procedures with a session cookie and no `X-Access-Mark`
would get 412, for queries too: `scripts/ui-crawl/report/scenario-api.ts` and
`e2e/pdf-export/pdf-export.test.ts`. Both read `accessMark` from `auth.me` after sign-in
and send the header. The server check gets no exception for them.

## Findings of the earlier review

Paths are under `apps/api/src` or `apps/web/src`.

1. Text left on a shared computer after the session ended. Partly closed. The dialog
   above the page is out of scope, and an `auth.me` answer without a session, also
   one asked after a 401, now unmounts the page and leaves it. A visible page nobody touches keeps its text until the next request, as
   before this change; blanking it on a timer would also lose the text of a person who
   signs in again in another tab.
2. Race of focus refetch and autosave after another person signed in. Closed by the
   server check and the reload above. Its deadlock and replay parts are rejected: no
   requests are queued for a new sign-in, and the transition link holds requests only
   during sign-out (`shared/lib/trpc/trpc.ts:99-105`,
   `shared/lib/auth/logout-then-redirect.ts:21`).
3. Renewal signing hydrated fields, `iat` and `exp` lost. Rejected:
   `modules/auth/session-renewal/session-token.ts:37-41` strips them,
   `session-renewal.routes.ts:82-85` drops the old section, and
   `session-token.ts:92-104` reads the times.
4. A copied cookie living ten hours after sign-out. Rejected: the sign-in lasts one hour
   (`session-token.ts:8`), sign-out ends its renewal (`modules/auth/auth.routes.ts:208-213`,
   `session-renewal.routes.ts:87-94`), and the base requirement is modified in this change.
5. Renewal under the sign-in limit per address. Rejected: it is mounted before that
   limiter (`bootstrap/auth-ingress.ts`, `mountSessionRenewal`) with a bucket per person
   (`infrastructure/throttler/rate-limit.middleware.ts:238`).
6. Incomplete comparison of rights. Closed by the access mark.
7. Validation of token times and of nothing left to renew. Rejected:
   `session-token.ts:45-54` and `78-89`, `session-renewal.routes.ts:143-145`.
8. Missing Origin, simple-request CSRF, caching. Origin, header and renewal caching are
   rejected as done (`session-renewal.routes.ts:48-62`). Accepted: `auth.me` joins
   `NO_STORE_TRPC_PATHS` (`bootstrap/api-ingress.ts:32`).
9. Four points. The `auth.me` shape only gains optional fields. No second window is
   opened by this change. No list of unsaved forms is needed: a change of access drops
   everything. The development identity after an expired cookie is left as it is: it is
   closed in production (`infrastructure/trpc/trpc/trpc.context.ts:197-200`), a test
   fixes it (`trpc.context.test.ts:273`), and it has no mark, so a tab of a real person
   is refused and reloads.
10. Idle time of an hour for personal data. Rejected here: it is the sign-in length that
    was there before (`session-token.ts:6-9`); shortening it is a separate decision.

## Findings of the second review

It read the text of an earlier version of this change.

- Section and authorship outside the server check. Fixed: section ids are in the mark.
  `activeReportSectionId` stays a pointer (`lib/dev-auth-fence/human-session.ts:33`).
- 401 of a renewal. The tab asks `auth.me` and drops only when the session or the mark is
  gone, because a 401 of renewal does not prove that.
- The same person loses text after sign-out or expiry. Accepted, see the supported way
  above.
- Sign-out not announced, comment drafts. The announcement is in the design; comment
  drafts unmount (`record-comment-drafts.tsx:81-93`).
- First requests without a mark, and data of one person under the mark of another.
  Fixed: requests wait for the mark, server rendering sends it, queries are checked.
- A heard mark waited for `auth.me`. Fixed: the tab drops at once.
- Renewal did not check the mark. Fixed: 412.
- Section of a renewed token. Rejected: the section comes from the database for the
  report chosen at sign-in (`session-renewal.routes.ts:82-85`,
  `human-session.ts:47-51`); only the report waits for the next sign-in.
- The old tab and batches. Fixed above.
- Impact. Fixed. `clearAccountCache` has one caller
  (`use-private-draft-cache-boundary.ts:65`).
- Missing tests. Added to sections 7 and 8 of the tasks. Renewal under the tab lock and
  the clock correction are done work with tests
  (`shared/lib/auth/logout-then-redirect.test.ts`,
  `session-continuity/renewal-request.test.ts`).
- Server drafts. Kept, see above.

## Findings of the third review

- Sign-in from the warning, missed new end, hydration as a cause, PDF job ids, start of
  renewal, a drop without a session, markless document, tests and inventory: in the
  sections above and in the tasks.
- A legacy token signed out and then renewed. Rejected: the reader gives such a token the
  hash of itself as `sid` (`session-token.ts:96-101`), sign-out records it
  (`modules/auth/auth.routes.ts:208-213`), and the single renewal claims the same key with
  `NX` (`session-revocation.service.ts`, `claimSingleRenewal`).
- 503 before 412, and the legacy claim before the mark check. Already closed: see the
  order of the renewal table.
- Server drafts after a move to another group. Kept, see above. PDF export and carry-over
  keep their own live checks and are not changed here.

## Risks

- A reload after a change of rights loses unsaved text of the same person. That is the
  chosen strict rule. A changed stage assignment or lead of a product or activity, and a
  new own section, reload the open tabs of that person.
- A deactivated or signed-out person loses the unsaved text of an open tab.
- A person who does not sign in again before the end loses the unsaved text.
- Protected requests of a page now wait for `auth.me`, and server rendering asks it
  before its other prefetches within the same time budget.
- A change that only the server knows about reaches the screen at the next observation;
  until then the text already shown stays visible.
- The active report is still chosen at sign-in. A person who stays signed in while a
  new week opens gets it in the token after the next sign-in, up to one hour later.
- A stolen cookie can be renewed, but only until the sign-in ends, so it lives no longer
  than before. A longer sign-in would lengthen that time. Sign-out, deactivation and the
  end of the sign-in stop the renewal; the Origin check does not, because it only stops
  other sites in a browser. Every renewal is in the audit log.
