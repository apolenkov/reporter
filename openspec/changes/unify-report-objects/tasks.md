## 1. Catalogue conversion

- [ ] Replace the temporary assignment model and separate activity API and table with one catalogue and editor.
- [ ] Ship one Prisma migration for Project, ProjectLead, ProjectStatus and required projectId. Enforce restrictive lead deletion, stage validity and symmetric links. Check actual use before removing display labels or Jira fields.
- [ ] Rehearse collision rollback, restore a backup and compare identities, links, counts, published records and search scopes on a disposable copy.

## 2. Writes

- [ ] Change only drafts during reassignment, advance affected versions once and reject stale writes. Prevent deletion of stage assignees.
- [ ] Preserve graph serialization until all assignment writers support per-report locking and section version checks. Exercise concurrent writes and stable lock ordering.

## 3. Readers

- [ ] Stamp snapshot version 2, normalize historical snapshots at one boundary and retain decision ownership.
- [ ] Check access before aggregation. Use typed severity, consistent stage-free signals and one ordering across roles, history, search, slides and both PDF locales.
