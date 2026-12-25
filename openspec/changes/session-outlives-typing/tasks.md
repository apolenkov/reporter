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

- [ ] 5.1 `accessMark` from `readLiveAccess` with no extra query; `ownSectionIds` in `auth.me`;
      both optional in `userSessionSchema` and omitted from the claims
  - Accepted when: unit tests show the mark changes with the person, role, group, each
    viewer grant, `canReview`, stage assignment, led product (`Project.leadId`) and led
    activity (`ProjectActivityLead`), does not change with names or a new week, and a
    renewed token holds neither field.
- [ ] 5.2 The check of `X-Access-Mark` in protected procedures; `auth.me` in
      `NO_STORE_TRPC_PATHS`; in `buildProtectedProcedure` the check runs after
      authentication and before the role middleware
  - Accepted when: the tests of 7.1 pass over HTTP and `auth.me` answers with `no-store`.

## 6. Access mark, web

- [ ] 6.1 The document mark, the header on both batch links; a new `auth.me` on
      `visibilitychange`, `focus`, `pageshow`, after 412 and after a mutation refused with
      403 or 404; the announcement of the mark and of a sign-out between tabs
  - Accepted when: the tests of 7.2 pass; without `BroadcastChannel` the tab works alone.
- [ ] 6.2 In the session provider unmount first and then reload or go to sign-in, also
      for a 401; remove the stored PDF job ids; remove the code this replaces; Russian and
      English refusal message
  - Accepted when: the tests of 7.3 pass and the old demotion tests of
    `session-provider.test.tsx` expect the reload.
- [ ] 6.3 `scripts/ui-crawl/report/scenario-api.ts` and
      `e2e/pdf-export/pdf-export.test.ts` read `accessMark` and send `X-Access-Mark`
  - Accepted when: the PDF export end-to-end test and a crawl scenario with a mutation
    pass, and a search of `scripts` and `e2e` finds no other mutation without the header.

## 7. Negative tests

Each test fails when the check it names is removed.

- [ ] 7.1 `apps/api/src/infrastructure/trpc/trpc/trpc.access-precondition.test.ts`
  - another person signed in: the cookie of B with the mark of A on a section save is
    412 and no row changes
  - viewer access taken away: after a grant is removed or `canReview` is switched off,
    the old mark is 412
  - rights lost: after a demotion or a removed stage assignment the old mark is 412 on a
    save and on the retained-records read; a mutation without the header is 412
  - led work taken away: after the lead of a product is reassigned or an activity lead is
    removed, the old mark is 412
  - group changed, over HTTP: the person signs in, is moved to another group and sends a
    section save with the old mark: 412 and not 403, and no row changes
- [ ] 7.2 `apps/web/src/shared/lib/trpc/trpc-access-mark.test.ts`
  - a later `auth.me` of another person does not change the header of the tab
  - a mutation refused with 403 or 404 asks for a new `auth.me`
  - between tabs: a tab that hears another mark or a sign-out on `weeklyreport:access`
    asks for `auth.me`; a successful sign-out is announced, a failed one is not
  - `focus` and `pageshow` each ask for `auth.me` while the cached answer is fresh
- [ ] 7.3 `apps/web/src/shared/lib/auth/session-access-change.test.tsx`
  - another person: the typed field, the query and mutation data are gone, one reload,
    no save call, no unload prompt, no stored PDF job id
  - deactivation: a 401 on a save unmounts the typed field before the tab goes to the
    sign-in page, with no unload prompt and no second save
  - the same person in another group, with a cached retained record open: the record
    text leaves the page and one reload
  - the same person with a removed own section: one reload, also when the next answer
    equals the first; an answer without a session goes to the sign-in page
  - controls: the same mark, a renamed group, a new section and a failed `auth.me` keep
    the typed field

## 8. Checks of the access mark

- [ ] 8.1 Types, ESLint, Prettier and the tests of the changed files
- [ ] 8.2 In a browser with two tabs: the same person signs in again and the text is
      saved; another person signs in and the first tab shows none of it
