## Why

Report surfaces answer "what is on fire" with numbers that cannot be compared. The live Portfolio Overview omits a blocked product that the Sections list below it shows. History says "All on track" when a third of the products has no status. The dashboard counts issue rows without naming the unit, and gives a lead the blocker of a co-author. The Russian report carries an English sentence built on the server.

## What Changes

- The live Portfolio Overview lists every product of the sections delivered to the reader, in addition to the products of the reader's groups, and names a product that belongs to another group. No additional rows are read.
- An overview tile says what submitted sections alone give, when drafts change the status.
- History entries carry the number of products without a status. "All on track" needs a status on every product.
- The red product roll-up carries its type only. Each surface takes the sentence from its dictionary.
- The dashboard risk card names its unit, the number of products and whether drafts are included. A lead's row shows the status of the lead's own section.

## Out of scope

- One rule for deriving a product status across slides, overview, report and history. It changes `status-risk-unification` and gets its own change.
- The group scope of any query.

## Impact

`packages/shared` report and history schemas; `apps/api` weekly report and my-history projections; `apps/web` report, history and dashboard surfaces with the `ru` and `en` dictionaries.
