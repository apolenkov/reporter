## Why

Two administrators can open the same user, product, reporting group, or activity, and the second Save silently overwrites the first administrator's changes. A stale edit form sends every field it loaded, so it can revert a role, a reporting group, or an owner without anyone noticing. Archiving and restoring from an older row have the same race.

## What Changes

- Admin reads (`admin.snapshot` users, groups, products and `projectActivity.list`) return each row's existing `updatedAt` value as its version marker. No database migration is added.
- Editing an existing user, product, group, or activity accepts an optional `expectedUpdatedAt`. When supplied, the row changes only if the stored `updatedAt` matches, through one conditional `UPDATE` inside the existing write transaction. A mismatch fails with a `CONFLICT` carrying a stable server message. Archive, restore, deactivate, and activate follow the same rule. Old open tabs that omit the field keep the previous behaviour.
- The admin edit windows keep the typed draft when that conflict arrives, show "Запись изменил другой администратор" at the top, and offer "Показать свежие данные" and "Отмена". Loading fresh data asks first when the draft is already edited, replaces the form with the fresh row and its version, and never overwrites input automatically.

- A lead assignment of a product stage has no version marker, so saving and removing it carry the assignee the administrator saw. A different stored assignee is refused with the same `CONFLICT` message; the stage editor reloads and keeps the refused pick.

## Non-goals

- No permission or role changes, no new migrations, no new dependencies, and no changes to report-section versioning.
- Snapshot export/restore keeps its bulk recovery contract; this change covers targeted admin edits, archive, and restore.

## Impact

Shared admin and project-activity schemas and their input types, admin entity/group/product writes and services, project-activity repository, tRPC admin and project-activity procedures, and the admin users, products, groups, and activities tabs with their shared entity dialog and ru/en dictionaries.
