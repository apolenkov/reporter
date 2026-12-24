# Change: faster-keyboard-entry

## Why

A lead who enters a week from the keyboard spends presses on getting to the field rather than on typing. A record opened for editing puts the caret before its text, a quick jump to a product stops on the product card instead of its new-record field, and the next-week field of the same product is several Tab stops away for every record of this week.

## What Changes

- The record text editor opens with the caret after the text.
- A quick jump to a lead's own product focuses the new-record field of this week; a collapsed card opens and a narrow week table shows that week. A product without such a field takes the focus itself, as before. The head and viewer reports keep their product header.
- The palette offers a lead a second entry for each product whose next-week field is on the page, for that field.
- A jump from another page waits for the field when the card renders first.
- Submitting from the header stays two presses of the same button: the first opens Review, the second asks to confirm. A test now holds it.

## Out of scope

The look of the screens, new keyboard shortcuts, server routes and query contracts. A link or an address naming a product does not move the focus into a field, so a phone opens its keyboard only for a jump picked in the palette.

## Impact

- Web: record text editor, quick-jump palette and its focus handling, one new string in `ru` and `en`.
- API and shared schemas: unchanged.
- Tests: caret position, jump target choice, keyboard-only path with its press count, submit from the header.
