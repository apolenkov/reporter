# Administration texts load on /admin only

## Why

The Russian dictionary chunk was one byte short of its budget, so any new text failed the build. About 30 % of it is administration text that leads and the head never see.

## What Changes

- The administration texts of each language are a chunk of their own that only `/admin` downloads, together with the rest.
- Texts that other pages show as well move out of the administration sections: publishing and archive confirmations, report history, the names of the administration sections and the required-field message.
- The page weight check holds each chunk to its own budget.

## Impact

No screen text, API or data changes. The server and the tests still hold the whole dictionary.
