## ADDED Requirements

### Requirement: The guided carry step records placement decisions on carry-over guarantees

The guided flow's Step 1 apply MUST record the lead's placement decisions through the canonical draft save pipeline of the lead's own open editable section and MUST NOT re-run automatic carry-over or re-carry published history: content already materialized by carry-over stays in place as the only occurrence of its `stableId`, so a `This week` choice for it writes nothing and leaves `carriedOver` as carry-over set it. The destination of each record is read from stored data as `lead-weekly-guided-flow` Step 1 defines, and the apply MUST NOT add a stored decision field. A placed item MUST keep the `stableId`, parent, stages, tag, and priority that carry-over preserved. Deduplication MUST follow `stableId` lineage only and MUST NOT use text similarity: two items with identical text but different lineage both remain. The apply MUST pass the same exact editable lifecycle-tuple guard carry-over enforces, MUST NOT write into a submitted section (`SECTION_ALREADY_SUBMITTED`, the guard already named in `report-section-write-gates`), and MUST NOT violate `PUBLISHED_RECORD_LOCKED`; it also MUST NOT alter or delete a resolved (cancelled) item that the canonical write gate keeps Restore-plan-only — the exact code of that lock is proven in tasks §1 before any requirement names it. A repeated, reloaded, or concurrent apply MUST resolve to at most one active occurrence per `stableId` per target week through the canonical optimistic section version, MUST NOT silently merge into newer data, and MUST NOT clear `carriedOver` except through the existing canonical confirmation, edit, or outcome paths, or a move to Next, as base «Carried work stays unconfirmed until the lead acts on it» defines. An explicit `Pause` choice MUST use the canonical paused tuple with its reason and MUST NOT alter the automatic system-pause projection rules for uncommitted planned work.

#### Scenario: A This week choice reuses the carried occurrence instead of cloning

- **GIVEN** an automatic carry-over already materialized a carried Current occurrence with `stableId` S
- **WHEN** the lead's Step 1 apply keeps S in `This week`
- **THEN** the same occurrence stays the only row for S in the current draft and `carriedOver` stays set
- **AND** parent, stages, tag, and priority are unchanged

#### Scenario: Identical text never merges lineages

- **GIVEN** two carried items with byte-identical text but different `stableId` values
- **WHEN** the lead applies placements for both
- **THEN** both occurrences remain distinct and dedup considers only `stableId`

#### Scenario: A submitted section rejects the apply without partial writes

- **GIVEN** the lead's target section became `submitted` after Step 1 was opened
- **WHEN** the lead activates the apply
- **THEN** the write is rejected with the canonical section-submitted error and no placement or pause change is committed

#### Scenario: A concurrent apply cannot duplicate a placement

- **GIVEN** the same draft is open in two tabs and one tab applied a placement for S
- **WHEN** the other tab applies a placement for S with its stale section version
- **THEN** the canonical version conflict rejects the stale write and both tabs converge on one occurrence for S

#### Scenario: Explicit pause does not touch the automatic projection

- **WHEN** the lead applies an explicit `Pause` choice for one eligible item
- **THEN** that item is paused with its lead-supplied reason
- **AND** the automatic Paused-work projection of other uncommitted planned work is unchanged
