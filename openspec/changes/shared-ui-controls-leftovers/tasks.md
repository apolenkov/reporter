## 1. Shared controls and status marks

- [x] 1.1 Move the remaining raw buttons to the shared `Button` without losing focus or handlers.
- [x] 1.2 Confirm occupied-week placement in the shared confirmation dialog with safe focus, Escape and focus restore.
- [x] 1.3 Share one accessible tooltip, replace important native `title` hints,
      and drop duplicates; leave the `features/report-pages` title-only exceptions
      listed in the proposal untouched.
- [x] 1.4 Adopt the shared `Badge` for repeated status pills and add any missing tone to it.
- [x] 1.5 Give blocked and at-risk distinct shared status shapes on every screen.
- [x] 1.6 Add clipped-only tooltip activation, explicit touch opening, and
      single-reading names for lock badges and clipped labels; keep the hidden
      department name in the accessibility tree.

## 2. Accessible names

- [x] 2.1 Scan every button and link with visible text in the web app.
- [x] 2.2 Align Russian and English dictionaries and transient labels so accessible names start with visible text.
- [x] 2.3 Update the affected tests to assert the new names by meaning.

## 3. Dialogs and fields

- [x] 3.1 Pin dialog actions while the body scrolls on low viewports for every dialog not using the shared body.
- [x] 3.2 Ask before Escape, backdrop or Cancel drops input in the new-period and request-changes dialogs.
- [x] 3.3 Move the form discard guard to shared UI and keep the admin guard as a re-export.
- [x] 3.4 Apply the 44px/16px phone field floor to raw search/growing text fields and shared base classes.
- [x] 3.5 Move the seven remaining custom form windows to the shared dialog and delete the old surface.

## 4. Acceptance

- [x] 4.1 Targeted Vitest, ESLint, Prettier and TypeScript checks for each part.
- [ ] 4.2 Root-wide `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`.
- [ ] 4.3 Browser check at 320×568, 844×390 and 360px/160% text, including axe.
