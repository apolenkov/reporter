## 1. Contract

- [x] 1.1 Rewrite the change for the reduced scope and validate it

## 2. API

- [x] 2.1 `auth_time` and `sid` in the token and a strict reader for them
- [x] 2.2 Sign-out ends the renewal of its sign-in, also when Redis is down
- [x] 2.3 `POST /auth/renew` with a test for every refusal and for the end of the sign-in
- [x] 2.4 A request limit of its own and an audit record
- [x] 2.5 A sign-in lasts one hour, set by one constant; renewal does not move its end

## 3. Web

- [x] 3.1 Renewal on opening and on activity, one for all tabs
- [x] 3.2 The warning five minutes before the end, in Russian and English

## 4. Checks

- [x] 4.1 Tests of the changed files, types, ESLint and Prettier
- [ ] 4.2 Full run and browser acceptance on the assembled tree

## 5. Access mark, API

- [ ] 5.1 `accessMark` from `readLiveAccess` with no extra read call, optional in
      `userSessionSchema` and omitted from the claims
  - Accepted when: unit tests show the mark changes with the person, role, group, each
    viewer grant, `canReview`, stage assignment, led product, led activity and authored
    section, does not change with names, and a renewed token does not hold it.
- [ ] 5.2 The check of `X-Access-Mark` in protected procedures, between `isAuthed` and
      the role middleware, and in renewal; `auth.me` in `NO_STORE_TRPC_PATHS`
  - Accepted when: the tests of 7.1 pass over HTTP.

## 6. Access mark, web

- [ ] 6.1 The document mark; protected operations held until the first `auth.me`; the header on
      both batch links and on renewal; server rendering sends the mark and hydration
      compares it; a new `auth.me` on `visibilitychange`, `focus`, `pageshow` and after
      a mutation refused with 403 or 404; the announcement of mark and sign-out
  - Accepted when: the tests of 7.2 pass and the first screen still renders on the server.
- [ ] 6.2 In the session provider unmount first and then reload or go to sign-in, for
      every cause in the design; remove the stored PDF job ids; remove the code this
      replaces; Russian and English refusal message
  - Accepted when: the tests of 7.3 pass and the old demotion tests of
    `session-provider.test.tsx` expect the reload.
- [ ] 6.3 `scripts/ui-crawl/report/scenario-api.ts` and
      `e2e/pdf-export/pdf-export.test.ts` read `accessMark` and send `X-Access-Mark`
  - Accepted when: the PDF export end-to-end test and a crawl scenario pass, and a search
    of `scripts` and `e2e` finds no other call of a protected procedure without it.

## 7. Negative tests

Each test fails when the check it names is removed.

- [ ] 7.1 `apps/api/src/infrastructure/trpc/trpc/trpc.access-precondition.test.ts`, over
      HTTP
  - another person signed in: the cookie of B with the mark of A is 412 on a section save,
    with no row changed, and on a private read
  - viewer access changed: a grant removed or added, `canReview` switched off or on: the
    old mark is 412
  - role changed: demotion, promotion and lead to head: the old mark is 412 and not 403
  - group changed: the person signs in, is moved and saves with the old mark: 412, no row
    changes
  - stage assignment, led product, led activity, authored section removed or given: the
    old mark is 412 on a save and on the retained-records read
  - deactivation: 401 and no row changes
  - a query and a mutation without the header are 412; a header on a session without a
    mark is 412
  - renewal with another mark or none is 412 without `Set-Cookie`
  - `auth.me`, alone and in a batch, answers with `no-store`
  - control: the same person signs in again, the old mark is accepted
- [ ] 7.2 `apps/web/src/shared/lib/trpc/trpc-access-mark.test.ts`
  - no protected operation is sent before the first answer of `auth.me`; public ones are,
    and a failed first `auth.me` fails the held ones instead of holding them
  - both batch links and renewal send the mark; a later `auth.me` with another person,
    other rights or no session does not change it
  - server data with another mark or none is not hydrated
  - a mutation refused with 403 or 404, `focus` and `pageshow` each ask for `auth.me`
    while the cached answer is fresh
  - a successful sign-out is announced, a failed one is not; without `BroadcastChannel`
    the tab works alone
- [ ] 7.3 `apps/web/src/shared/lib/auth/session-access-change.test.tsx`
  - for each cause, the typed field, comment draft, query and mutation data and stored PDF
    job id are gone, with no save call and no unload prompt: another mark (person, group,
    role, viewer grant, stage assignment, section), no session, 401 of a save, 401 of a
    renewal, 412, a heard mark and a heard sign-out while `auth.me` fails
  - a cached retained record open: its text leaves the page
  - an answer in flight that arrives after the change brings nothing back, and an answer
    equal to the first does not undo the drop
  - controls: the same mark, a renamed person or group and a failed `auth.me` keep the
    typed field

## 8. Checks of the access mark

- [ ] 8.1 Types, ESLint, Prettier and the tests of the changed files
- [ ] 8.2 In a browser with two tabs: the same person signs in again and the text is
      saved; another person signs in and the first tab shows none of it; rights are
      changed in the admin screen while a tab holds unsaved text; an autosave that meets
      412 writes nothing
