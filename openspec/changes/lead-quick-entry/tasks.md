## 1. Shortcut registry and platform labels

- [x] Describe every existing combination (week moves, Ctrl/⌘+Enter, Ctrl/⌘+Shift+Enter, fullscreen F, slide arrows, Ctrl/⌘+K, `?`) in one registry with screen and role availability.
- [x] Format visible labels and `aria-keyshortcuts` per platform: `⌘`/`⌥` on macOS, `Ctrl`/`Alt` elsewhere.

## 2. Quick jump

- [x] Add the quick-jump dialog (dialog, combobox search, listbox, arrows, Enter, Escape, focus return) and global `Cmd/Ctrl+K` handler that ignores an open modal.
- [x] Build options from the role's menu pages, week list, and the products/leads of the shown or current report; read with existing queries only what the screen has not read, add no address and hide other roles' data.
- [x] Focus a lead's section, and show a product or lead that a folded group or the submitted-only view keeps off the page.
- [x] Add the visible `Quick jump` entry with key labels to the header menu for desktop and phones.

## 3. Shortcut list

- [x] Open the shortcut list on `?` outside editable fields, listing only combinations active on the current screen for the current role.
- [x] Keep `?` typed as a normal character inside inputs.

## 4. Week-move hints and Alt+Arrow scope

- [x] Add `aria-keyshortcuts` and a shared `packages/ui` tooltip with platform keys to the week-move record action.
- [x] Ensure `Alt+←` outside a record is never intercepted or prevented.

## 5. What changed since last week

- [x] Write a pure function comparing a current record with its previous-week predecessor (status, risk presence, text) with unit tests.
- [x] Render a short words-only line on current records that have a predecessor and a comparable change; render nothing otherwise.

## 6. Consecutive entry

- [x] Verify (and fix if needed) that `Ctrl/⌘+Shift+Enter` moves focus to a new empty field of the same week and that typed text survives week switching and opening the shortcut dialogs.

## 7. Keyboard-only path

- [x] Add a keyboard-only test that adds five records across two weeks with `userEvent` and counts key presses; report the count for the base commit and this change.

## Docs

- [x] Checked `docs/coming-soon.md`: the quick-entry and mobile-report-entry intents are already absent, so nothing was removed there.

## Verification

- [x] `cd apps/web && pnpm exec vitest run <touched folders>`
- [x] `pnpm exec eslint --max-warnings=0 <touched files>`
- [x] `pnpm exec tsc6 --noEmit -p apps/web/tsconfig.json`
- [x] `pnpm exec prettier --write <touched files>`
- [x] `npx openspec validate lead-quick-entry --strict`
- [x] `git diff --check`
