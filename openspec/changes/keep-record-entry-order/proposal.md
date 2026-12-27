## Why

A lead who saves consecutive records sees them shuffled by random identifiers.

## What Changes

- Keep existing record identities and use a monotone UUIDv7 sequence for new records.
- Order records consistently across editors, readers, slides and print.
- Keep the phone input still when an edit hint or Undo appears, including with enlarged text. Let failed saves and offline messages use as many lines as needed.

## Impact

Shared ordering and identity creation, draft writes, projections and week page.
The Prisma client default changes without a database migration.
