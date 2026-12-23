## MODIFIED Requirements

### Requirement: Lead form draft orchestration is isolated behind a tested hook

The lead report form at `/reporter/report/[reportId]` MUST keep its server-section
draft mirror, stable draft payload, autosave baseline, stale-version conflict
handler, and optimistic-lock version owner behind a feature-local hook. The
hook MUST use the existing `sectionToDraftPayload` and `useLeadFormAutosave`
contracts, and it MUST NOT introduce new tRPC procedures, schemas, product UI
strings, or write endpoints. The hook MUST NOT silently discard unsaved local
edits (a dirty draft) on any reseed: when an incoming server section merely
echoes back the save that is (or was) in flight, a refetch triggered by the
hook's own autosave success MUST reconcile the optimistic-lock version
without replacing the local draft content the lead is actively editing; when
an incoming server section reflects a genuine external edit while the draft
is dirty, or closes the section for editing, the hook MUST list the edits the
newer section replaces, or show the existing conflict/reload toast when it
replaces none, rather than swapping the draft content without warning. A clean (non-dirty) draft
may still be reseeded silently when clean.

#### Scenario: Fresh server data seeds the draft without marking it dirty

- **WHEN** `leadForm.byPeriod` loads a section for the lead edit form
- **THEN** the hook exposes that section as the local draft
- **AND** computes the autosave initial saved key from the server payload
- **AND** autosave treats the freshly loaded draft as already saved

#### Scenario: Same-payload refetch preserves local draft edits

- **WHEN** React Query delivers a new server section object whose stable draft
  payload is byte-identical to the last server payload
- **THEN** the hook MUST update the current optimistic-lock version
- **AND** MUST NOT replace the local draft mirror

#### Scenario: In-flight-save echo does not clobber keystrokes typed during the round trip

- **GIVEN** the lead is typing into a section and autosave has started saving
  an earlier snapshot of the draft
- **WHEN** the lead keeps typing before the save's success-triggered refetch
  resolves, and the refetched server section's draft payload differs from the
  last-seen server payload only because it echoes the in-flight save
- **THEN** the hook MUST NOT overwrite `draftSection` with the refetched
  server section
- **AND** the keystrokes typed during the round trip MUST remain present in
  the local draft
- **AND** the optimistic-lock version MUST still update from the refetch

#### Scenario: A genuine external edit reseeds a clean draft

- **GIVEN** the lead's local draft is NOT dirty (no unsaved edits)
- **WHEN** a refetched server section's draft payload differs from the
  last-seen server payload for a reason other than echoing the local
  in-flight save (for example another writer changed the section)
- **THEN** the hook reseeds `draftSection` from the server section as before

#### Scenario: A genuine external edit never silently clobbers a dirty draft

- **GIVEN** the lead has local unsaved edits in progress (dirty draft)
- **WHEN** a refetched server section's draft payload differs from the
  last-seen server payload for a reason other than echoing the local
  in-flight save (for example another writer changed the section)
- **THEN** the hook MUST NOT silently overwrite `draftSection` with the
  refetched server section
- **AND** the same `handleConflict` path that stale-version conflicts use
  lists every local edit the newer section does not carry
- **AND** the lead sees the conflict/reload toast instead when nothing was lost

#### Scenario: Server-assigned ids reconcile even when content reseed is suppressed

- **GIVEN** a save assigns a new server-side id to a client-temp record (for
  example a newly created item)
- **WHEN** the reseed is otherwise suppressed because the lead has unrelated
  unsaved edits
- **THEN** the newly assigned server id still reaches the local draft so a
  subsequent save references the real id

### Requirement: Stale-version conflicts refetch and surface the reload message

The hook MUST expose the same conflict handler used by autosave, submit, and
fill-from. A stale-version conflict MUST refetch `leadForm.byPeriod` and either
list the edits that did not get into the report or, when there are none, show the
canonical form reload/error toast. It MUST NOT silently discard local edits or
mark them saved.

#### Scenario: Submit conflict reloads the section

- **GIVEN** every local edit is already saved
- **WHEN** the submit mutation reports a stale-version conflict
- **THEN** `leadForm.byPeriod` is refetched
- **AND** the lead sees the canonical form reload message

#### Scenario: Autosave conflict suppresses the generic autosave toast

- **WHEN** autosave reports a stale-version conflict
- **THEN** the conflict handler handles the refetch/message path
- **AND** the autosave hook MUST NOT also show the generic autosave failure toast

## ADDED Requirements

### Requirement: Edits lost to a version conflict stay available

When a newer version of a report section replaces unsaved edits, the lead form
MUST list each of them until the lead closes the list, applies the edit again or
the section carries the same value. An edit is what a person changed: text,
status, stage, date, order, a new record or a deletion. Derived and service
fields MUST NOT be listed. The list MUST show only the changed fields the newer
section does not carry, and MUST offer to copy each edit.

Applying an edit again MUST put only its changed fields over the current
section and save it with the current version. When the current section has no
place for the edit or cannot be edited, the list MUST offer only the copy.

The list MUST belong to one report section, survive a change of the report view,
and be the only notice of the conflict. The page MUST ask before it is closed
while the list is not empty. The list lives in the open page and is not stored.
While a record editor keeps its own refused input for recovery, that input MUST
NOT be listed a second time.

#### Scenario: A status is lost to a save in another tab

- **GIVEN** the section was saved in another tab
- **WHEN** autosave of a changed status is refused as stale
- **THEN** the newer section is loaded and the list shows the status
- **AND** no conflict toast is shown

#### Scenario: An edit is applied again

- **WHEN** the lead applies a listed edit again
- **THEN** its changed fields are saved over the newer version
- **AND** fields changed only in the other tab keep their newer values
- **AND** the edit leaves the list

#### Scenario: The server already has the same value

- **WHEN** the newer section carries the value the lead entered
- **THEN** that edit is not listed

#### Scenario: The record was deleted in another tab

- **WHEN** the newer section no longer has the edited record
- **THEN** the list says so and still offers the copy
- **AND** applying the edit again returns the record if its product or activity is still available

#### Scenario: The reload fails

- **WHEN** the newer section cannot be loaded after a conflict
- **THEN** the list stays on screen, also over the load error, and offers to load again
- **AND** applying an edit is not offered until the newer section is loaded

#### Scenario: Another view or section is opened

- **WHEN** the lead switches between the overview and the editor
- **THEN** the list stays
- **AND** another report section does not show it

#### Scenario: A second conflict follows

- **WHEN** another conflict replaces more edits while the list is not empty
- **THEN** the new edits join the list
- **AND** the later value of the same field replaces the earlier one
