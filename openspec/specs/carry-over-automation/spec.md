# carry-over-automation Specification

## Purpose

Carry eligible unfinished work into a new reporting period automatically and keep it unconfirmed until the lead acts. The race-safe execution write and its committed-row results live in `carry-over-write-integrity`.

## Requirements

### Requirement: Eligible unfinished prior-period work carries into a new period automatically

A lead's eligible unfinished prior-period work MUST be carried forward into a new period automatically when the lead's section for that period is established, with no manual head action. The carry-over consumer MUST choose at most one target Item occurrence per source `stableId` using this precedence:

1. Items with a resolution, or progress `done`, `paused`, or `postponed`, are not active rollover candidates.
2. An explicit next-period commitment (`type: "next"` not already carried, or a Current item with nonblank `nextStepText`) wins and becomes one Current `planned` target occurrence. For a Current item the target text is the next-step text; source result and history remain unchanged.
3. If no explicit commitment exists, a Current `in_progress` item continues once as a Current `in_progress` target occurrence. It is marked carried and unconfirmed, so rollover does not count it as a new weekly result.
4. Remaining unstarted `planned` work does not become an active target occurrence and MUST be projected in the target period's Paused work register as automatically paused with a system reason that it was not scheduled for the new week.

Every created Item MUST preserve `stableId`, parent, stages, tag, and priority; clear `nextStepText`; set `carriedOver: true`; and clear `pausedReason` because paused work is excluded. Items and unresolved decisions MUST have their Product or Activity attached to the target section. A complete unresolved decision (no `resolvedAt`) is cloned with `resolvedAt: null`. An incomplete decision MUST NOT carry from a live source or a published snapshot; its author retains scoped recovery under `lead-retained-incomplete-records`.

The write-integrity guard MUST hold: carry-over writes only into an exact editable lifecycle tuple (`status: 'draft'`, `periodState: 'open'`, `periodStatus: 'open'`, or `status: 'published'`, `periodState: 'open'`, `periodStatus: 'reopened'`, with `archived: false`) and MUST NOT overwrite a submitted target section. Carry-over MUST be idempotent: re-establishing the same section MUST NOT duplicate rows, including duplicate eligible source occurrences with one `stableId`; the existing per-section lineage key and source/target execution dedupe remain authoritative. The automatic path records `CarryOverExecution` and `CarryOverRecord` rows.

For a published source, eligible content MUST come from the immutable published snapshot. Its frozen author ids MUST be intersected, in one current-user query, with users that still exist and are active before target sections are materialized. A missing or deactivated historical author MUST NOT create a target section or abort carry-over for remaining active authors.

#### Scenario: eligible unfinished work is carried without a head click

- **GIVEN** one lineage has an unfinished Current result and an explicit next-period commitment
- **WHEN** automatic carry-over establishes the new section
- **THEN** exactly one Current `planned` target occurrence contains the commitment text, keeps the lineage and priority, and has no next commitment
- **AND** the source result and published snapshot remain unchanged

#### Scenario: an explicit next step preserves the current result

- **GIVEN** a Current item has a weekly result and a distinct next commitment
- **WHEN** its eligible commitment carries into the next period
- **THEN** the new Current item contains the commitment text, is planned and unconfirmed, keeps the same stableId, and has no next commitment
- **AND** the source occurrence and published snapshot remain unchanged

#### Scenario: unfinished Current work continues without inventing a result

- **GIVEN** a Current `in_progress` item has no explicit next-period commitment
- **WHEN** automatic carry-over establishes the new section
- **THEN** exactly one Current `in_progress` target occurrence keeps its text and lineage and is marked carried and unconfirmed
- **AND** it does not count as a confirmed result for the target week until the lead updates it

#### Scenario: finished prior work is not carried

- **WHEN** a prior-period item is resolved or has progress `done`
- **THEN** no active target occurrence is created
- **AND** its source history and resolution audit remain unchanged

#### Scenario: postponed prior work is replanned manually

- **WHEN** a prior-period item has progress `postponed`
- **THEN** no active target occurrence is created
- **AND** the lead may replan it explicitly when relevant

#### Scenario: paused commitments remain suspended

- **GIVEN** a paused item retains its pause reason or next commitment
- **WHEN** automatic carry-over runs
- **THEN** no active target occurrence is created
- **AND** the source pause reason remains unchanged and resumption requires explicit action

#### Scenario: uncommitted planned work is paused automatically

- **GIVEN** a Current `planned` item has neither an explicit next-period commitment nor confirmed progress
- **WHEN** the new period's carry-over and open-work projection are established
- **THEN** no active target occurrence is created
- **AND** Paused work shows the lineage once as automatically paused because it was not scheduled for the new week, while source history remains unchanged

#### Scenario: duplicate source lineage yields one target occurrence

- **GIVEN** more than one eligible source representation shares a `stableId`
- **WHEN** carry-over runs or is replayed
- **THEN** the target section contains at most one occurrence for that `stableId`
- **AND** the explicit commitment takes precedence over fallback continuation

#### Scenario: no prior period carries nothing

- **WHEN** a lead's section is established on a period that has no prior period
- **THEN** nothing is carried and no error is raised

#### Scenario: published history targets only current active authors

- **GIVEN** a published snapshot contains active, deactivated, and since-removed historical authors
- **WHEN** automatic carry-over prepares the target period
- **THEN** it preserves the frozen source content but creates target sections only for current active authors
- **AND** missing or deactivated authors neither receive sections nor abort remaining carry-over

#### Scenario: a missing target parent receives no carried records

- **GIVEN** the source item's or unresolved decision's Product or Activity is absent from the target section
- **WHEN** automatic carry-over runs
- **THEN** it creates neither that item nor that decision

#### Scenario: re-establishing the section does not duplicate

- **WHEN** a lead's new-period section is established again after carry-over completed
- **THEN** no carried item or decision is duplicated

#### Scenario: a submitted target is never overwritten

- **WHEN** carry-over targets a submitted section or a published or archived period
- **THEN** the write-integrity guard rejects the write without partial changes

### Requirement: Carried work stays unconfirmed until the lead acts on it

A Current occurrence with `carriedOver: true` awaits lead confirmation. It MUST remain visible and MUST block submit completion (`UNCONFIRMED_CARRIED_ITEM`); submit MUST NOT silently clear the marker. Explicit confirmation, editing, or an explicit terminal outcome MUST clear the marker through the authorized write path (an outcome clears it in the same transaction as the outcome and its audit event). Moving an occurrence to Next MUST clear the marker because that move is an explicit author plan, so the occurrence stays eligible for a later carry-over. Resolved decisions (`resolvedAt` set) and incomplete decisions MUST NOT carry.

#### Scenario: Unconfirmed carried work reaches submit

- **WHEN** an editable section contains a Current occurrence with `carriedOver: true`
- **THEN** submit is rejected with `UNCONFIRMED_CARRIED_ITEM` and guidance names the item to update
- **AND** submit does not clear the marker

#### Scenario: A lead confirms carried work

- **WHEN** the lead confirms a carried Current occurrence without editing it
- **THEN** only `carriedOver` is cleared and reload observes the confirmed state

#### Scenario: Carried work is cancelled before confirmation

- **WHEN** the lead records an explicit terminal outcome for a carried Current occurrence
- **THEN** the outcome transaction clears `carriedOver` together with the outcome and audit event
- **AND** submit is not blocked by a stale confirmation marker

#### Scenario: Work is moved through consecutive periods

- **WHEN** work carried into Current B is explicitly moved to Next B and period C opens
- **THEN** the move clears `carriedOver` in Next B and carry-over creates one unconfirmed Current occurrence in C
- **AND** text, status, priority, stable identity and history are preserved without duplicates

#### Scenario: resolved decisions do not carry

- **WHEN** the authoritative predecessor contains both resolved and unresolved decisions
- **THEN** only complete unresolved decisions are created in the editable target with `resolvedAt: null`

#### Scenario: incomplete decision is excluded from a live source

- **GIVEN** a live source contains an incomplete decision and a complete unresolved decision with an eligible target parent
- **WHEN** carry-over runs and is replayed
- **THEN** the complete decision carries once and the incomplete decision is not carried or reported as carried
- **AND** the author retains the incomplete source draft for authorized recovery

#### Scenario: published source excludes the retained draft

- **GIVEN** a published snapshot contains a complete unresolved decision and omits an incomplete decision retained privately by its author
- **WHEN** carry-over uses that snapshot
- **THEN** the complete decision remains eligible under existing rules and the retained draft is not carried
- **AND** omission disclosure does not claim that the omitted draft was carried or that no incomplete record was omitted

### Requirement: Automatic carry-over has no manual banner

The head report surface MUST NOT render a manual "Copy forward unfinished"
action because carry-over runs automatically. The head MUST NOT be shown a
manual action that duplicates the automatic behavior.

#### Scenario: a newly opened period shows no manual banner

- **WHEN** a head opens a newly opened period whose leads had unfinished
  prior-period work
- **THEN** no "Copy forward unfinished" banner is shown
- **AND** the carried work is already present in the leads' sections

### Requirement: The guided carry step records placement decisions on carry-over guarantees

The guided flow's Step 1 apply MUST record the lead's placement decisions through the canonical draft save pipeline of the lead's own open editable section and MUST NOT re-run automatic carry-over or re-carry published history: content already materialized by carry-over stays in place as the only occurrence of its `stableId`, so a `This week` choice for it writes nothing and leaves `carriedOver` as carry-over set it. The destination of each record is read from stored data as `guided-batch-carry-over` Step 1 defines, and the apply MUST NOT add a stored decision field. A placed item MUST keep the `stableId`, parent, stages, tag, and priority that carry-over preserved. Deduplication MUST follow `stableId` lineage only and MUST NOT use text similarity: two items with identical text but different lineage both remain. The apply MUST pass the same exact editable lifecycle-tuple guard carry-over enforces, MUST NOT write into a submitted section (`SECTION_ALREADY_SUBMITTED`, the guard already named in `report-section-write-gates`), and MUST NOT violate `PUBLISHED_RECORD_LOCKED`; it also MUST NOT alter or delete a resolved (cancelled) item outside Restore plan. The write gate MUST reject such changes with `ITEM_RESOLUTION_LOCKED`. Only confirmation of a legacy carried marker from true to false is exempt when the cancelled record otherwise stays unchanged. A repeated, reloaded, or concurrent apply MUST resolve to at most one active occurrence per `stableId` per target week through the canonical optimistic section version, MUST NOT silently merge into newer data, and MUST NOT clear `carriedOver` except through the existing canonical confirmation, edit, or outcome paths, or a move to Next, as base «Carried work stays unconfirmed until the lead acts on it» defines. An explicit `Pause` choice MUST use the canonical paused tuple with its reason and MUST NOT alter the automatic system-pause projection rules for uncommitted planned work.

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
