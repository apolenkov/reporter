## 1. Contracts and browser scenarios

- [x] Spec deltas for the changed behavior.
- [x] Browser scenario expectations follow the new controls and names.
- [x] Run all `e2e/lead-form` browser scenarios separately before the merge. `check:full` does not run them.

## 2. Build identity

- [x] Verify the signed-in menu for local, release and unknown builds and restrict the sign-in footer to a short revision.

## 3. Lead editing and review follow-up

- [x] Inspect each lead editing surface, menu and navigation path at 1440px and 360px on a private example.
- [x] Sign in with tied creation times, answer previous work, write both weeks, review and submit at each width.
- [ ] Check the unavailable previous plan and the separate older history case.
- [ ] After visual acceptance, cover the changed record controls, layout and lead period selection with focused tests.
- [x] Review the session ordering separately from the form.
- [ ] After visual acceptance, check the picker and nested dialogs with Escape, toast overlap, focus return and text wrapping.
- [ ] Review the final delta, run the lead browser scenarios and the final full check.

## Status controls and navigation

- [x] Show one menu trigger per editable status and preserve focus and confirmation.
- [x] Remove Trends only from lead navigation and check the direct route.
- [x] Check the lead on a separate example at 360, 1440 and 1728.

## Return to the week

- [ ] Scope folding by user and report. Ignore previous unscoped preferences.
- [ ] Persist only draft fields in this tab. Test expiry, sign-in, stable identity, switching users, discard and save.
- [ ] Exercise one browser journey with API, PostgreSQL and Redis, including return to editing.
