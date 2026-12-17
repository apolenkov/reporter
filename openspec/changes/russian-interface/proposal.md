# Proposal

## Why

The owner reads the product in Russian and wants Russian as the base interface
language with English available as a second language. Today every static UI
string in `apps/web` is hardcoded in English, the document language is always
`en`, and display headings use a font without Cyrillic glyphs.

## What Changes

- Make Russian the primary UI language and English the second language. The
  choice comes from an explicit cookie, otherwise Russian; the browser locale is
  ignored. URLs carry no locale segment.
- Use `next-intl` (pinned version in `apps/web/package.json`) with typed,
  area-split dictionaries and no hardcoded UI copy in translated files.
- Add a header language switcher «Русский / English» that works with the
  keyboard and at 390 px with a 44 px touch target, and preserves unsaved form
  input when the language changes.
- Translate the lead weekly report screen in stage 1: header and menu, three
  guided steps, buttons, hints, empty states, errors, toasts, confirmation
  dialog and accessible names.
- Use library date, number and plural formatting, including Russian plural
  forms 1, 2, 5 and 21.
- Replace the display font without Cyrillic with a close Cyrillic-capable font.
- Keep user-entered text verbatim in every language.

## Non-goals

- No translation of other screens, server messages, emails, PDF exports or
  slides; stage 1 records their inventory for a later stage.
- No locale-prefixed routes, no browser-language detection and no new runtime
  service.
- No database or API contract changes.

## Impact

- `apps/web` layout, navigation, i18n foundation and the lead weekly report
  screen.
- `docs/agent-rules.md` and the OpenSpec conventions; existing repository rule
  «UI copy is English» is replaced by Russian primary / English second.
- `pnpm-workspace.yaml` records the refused `@parcel/watcher` install script
  with its reason.
