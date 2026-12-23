## Why

A published week shows a co-author's stage statuses on a lead's slides, but the publication stores only the author's mark. The status is derived again on every read, so a later change of the rule changes a week that is already published.

## What Changes

- A publication stores the shown status of every own stage beside the author's mark.
- Slides, the co-author projections and the lead overview of a published week take the stored stage status.
- A snapshot stored before this change has no such status. It opens as before, and its stages answer by the current rule.

## Out of scope

- Rewriting stored snapshots.
- Who may read a co-author's stages: the shared-product scope does not change.

## Impact

`packages/shared` section schema and status module; `packages/report-persistence` snapshot builder; `apps/api` cross-author projection; `apps/web` slide and overview models. No database migration.
