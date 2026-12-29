## Why

The same weekly work has two parent types, two sets of assignments and two status paths. A change in required stages should not require moving a team's history.

## What Changes

- Use one report object with zero or more required stages and explicit group membership.
- Keep one contribution per author, week and object. Count visible objects once.
- Rehearse the conversion on an isolated copy before switching any client.

## Impact

Catalogue, access checks, section writes, published reads, exports and search must switch together. Apply one transactional Prisma migration. Rehearse it and restore the backup on an isolated copy before switching.
