# Tasks

## 1. Language contract

- [x] Author the interface-language OpenSpec change and replace the English-only UI rule.

## 2. Foundation (`@weeklyreport/web`)

- [x] Refuse `@parcel/watcher` install script in `pnpm-workspace.yaml` with its reason; verify frozen install and web build.
- [x] Configure `next-intl` request resolution from the cookie (default `ru`) and `<html lang>`.
- [x] Add typed area-split dictionaries (`ru`, `en`), provider and header language switcher.
- [x] Replace the Latin-only display font with a Cyrillic-capable font and capture before/after frames.

## 3. Lead weekly report screen

- [x] Translate the lead weekly report screen copy: header, menu, guided steps, buttons, hints, empty states, errors, toasts, confirmation dialog and aria labels.
- [x] Format dates, numbers and plurals through the library; add Russian 1/2/5/21 plural tests.
- [x] Keep user-entered text verbatim.

## 4. Guards and evidence

- [x] Add dictionary parity/placeholder/empty/size guard tests, hardcoded-copy lint scope and corruption proofs.
- [x] Keep existing form tests on the English dictionary and add a Russian main-path run (carry, entry, preview).
- [x] Record the stage 2 inventory of remaining surfaces.
- [x] Build the standalone Russian demo stand and capture required frames.
- [x] Run typecheck, lint, format and affected web tests; write the report.
