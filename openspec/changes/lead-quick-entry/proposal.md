# Change: lead-quick-entry

## Why

A lead enters a week from the keyboard or a phone, but nothing on screen tells them which keys work, there is no fast way to jump to a week, product, lead or page, and a record carried over from last week does not show what changed since then. The approved three-step week flow stays as it is; this change adds the missing keyboard affordances and the week-over-week summary around it.

## What Changes

- A shared quick-jump palette on every signed-in screen, opened by `Cmd/Ctrl+K` or by a visible `Quick jump` entry with its shortcut in the header menu. It lists the pages of the role's menu, weeks from the report list the screen already reads, and, on a report screen, the products and leads that screen already loaded. It adds no server request and no new address, hides other roles' data, ignores the shortcut while another modal is open, and behaves as a combobox/listbox dialog with arrow keys, Enter, Escape and focus return.
- A shortcut list dialog opened by `?` (when focus is not in a text field), showing only shortcuts that act on the current screen for the current role. All combinations live in one registry used by the dialog, the hints and `aria-keyshortcuts`; macOS shows `⌘` and `⌥`, other platforms `Ctrl` and `Alt`.
- The week-move record button exposes `aria-keyshortcuts` and a shared tooltip with its keys. `Alt+←` outside a record is not intercepted so the browser Back action keeps working.
- Each current-week record with a predecessor in the previous week shows a short plain-language line: workflow status changed (`was: …`), a risk appeared or cleared, or the text changed. The comparison is a pure function over data the screen model already holds; with no data there is no line.
- Consecutive entry is verified: saving with `Ctrl/⌘+Shift+Enter` leaves focus in a new empty field of the same week, and typed text survives switching weeks and opening the shortcut dialogs.
- A keyboard-only path adds five records across two weeks with the same test counting key presses on the base commit and on this change.

## Out of scope

Rebuilding the approved three-step week flow, new server routes or query contracts, new global navigation addresses, editable shortcut remapping, drag-and-drop and changes to the attention-grabbing layout or colors of the overview.

## Impact

- Web: shared shortcut registry and dialogs; header navigation entry; overview record line and week-move actions; dictionaries in `ru` and `en`.
- API and shared schemas: unchanged.
- Tests: registry formatting and screen filtering, quick-jump sources and role isolation, modal guard and focus return, shortcut dialog and `?` in inputs, move-button tooltip and Alt+Arrow scope, week-change pure function and rendering, consecutive entry retention, keyboard-only path with key-press count.
