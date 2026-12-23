## Why

History shows numbers a reader cannot act on. The card edge is green for every week. The rail adds up product statuses across weeks, so 15 products become "30 on track". The streak counts rows of the filtered list, so a missing week does not end it and the archive switch changes it. A published week shows its publication time as its creation time, so it reads as sent before it was created.

## What Changes

- The card edge takes the worst product status of the week; a draft stays neutral. Zero counts are not shown.
- The rail compares the latest completed week with the completed week before it. Sums across weeks, the average and the completion rate are removed.
- The streak follows calendar weeks over the whole history, archived weeks included. `reports.compiledHistory` returns it as `completedStreak`.
- A published personal entry carries no creation or edit time, because its snapshot keeps none.

## Out of scope

- Shared UI components, week bars and the archive notice between cards.

## Impact

`packages/shared` history schema and week streak; `apps/api` history queries; `apps/web` history page with the `ru` and `en` dictionaries; demo seeds. No migration.
