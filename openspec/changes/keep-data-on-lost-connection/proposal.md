## Why

When a refresh fails, screens replaced loaded data with an error, and a notification repeated the same
error on top of it. An answer that is not JSON reached the reader as "Unexpected token". The menu waited
for the slowest table, and placeholders did not match the pages they stood for.

## What Changes

- Loaded data stays after a failed refresh. One notice says how old it is and repeats the request.
- A failed first load is an error block with a retry in place of the content, without a second message.
- A lost connection and a proxy page are named as an unavailable server, with what to do next.
- The session and heavy tables load in requests of their own.
- Placeholders of the lead overview, the history, the Admin tables and the weekly report match the loaded pages.

## Impact

- Specs: `client-error-policy`, `loading-layout-stability`.
- Code: the error formatter, the query client link, the head dashboard, reports, the lead form and Admin.
