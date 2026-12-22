# lead-form-draft-orchestration Specification

## Purpose

Coordinate lead draft state and optimistic-lock versions through one tested hook that refetches and reports stale-version conflicts.

## Requirements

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
is dirty, the hook MUST surface the existing conflict/reload toast rather
than swapping the draft content without warning. A clean (non-dirty) draft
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
- **AND** the lead sees the existing conflict/reload toast (the same
  `handleConflict` path stale-version conflicts already use) so the
  overwrite is visible and explained, never a silent swap

#### Scenario: Server-assigned ids reconcile even when content reseed is suppressed

- **GIVEN** a save assigns a new server-side id to a client-temp record (for
  example a newly created item)
- **WHEN** the reseed is otherwise suppressed because the lead has unrelated
  unsaved edits
- **THEN** the newly assigned server id still reaches the local draft so a
  subsequent save references the real id

### Requirement: Optimistic-lock version stays current for every write consumer

The hook MUST own the lead section's current optimistic-lock version as both
React state and a synchronous ref. Autosave success, server refetch, submit, and
fill-from MUST all use the same current version source so no write replays a
stale closure.

#### Scenario: Autosave bump reaches submit

- **WHEN** autosave succeeds and the server returns a higher section version
- **THEN** a later submit from `LeadForm` MUST send that higher version

#### Scenario: Refetch-only version bump reaches fill-from

- **WHEN** a refetch changes only the server section version and not the stable
  draft payload
- **THEN** a later fill-from request MUST send the refetched version
- **AND** the version-only bump MUST NOT schedule an autosave by itself

### Requirement: Stale-version conflicts refetch and surface the reload message

The hook MUST expose the same conflict handler used by autosave, submit, and
fill-from. A stale-version conflict MUST refetch `leadForm.byPeriod` and show
the canonical form reload/error toast instead of silently discarding or marking local
edits saved.

#### Scenario: Submit conflict reloads the section

- **WHEN** the submit mutation reports a stale-version conflict
- **THEN** `leadForm.byPeriod` is refetched
- **AND** the lead sees the canonical form reload message

#### Scenario: Autosave conflict suppresses the generic autosave toast

- **WHEN** autosave reports a stale-version conflict
- **THEN** the conflict handler handles the refetch/message path
- **AND** the autosave hook MUST NOT also show the generic autosave failure toast

### Requirement: Transient editing actions are bound to one report generation

The `/reporter/report` editor MUST key quick-add state, loaded context, and modal save callbacks by the current report and section identity. A callback captured for one generation MUST NOT read from or write to another generation.

#### Scenario: Navigation occurs with a quick-add modal open

- **WHEN** the user opens quick add for report A and navigation loads report B before the modal saves
- **THEN** the transient modal is closed or invalidated and saving it cannot mutate report B

#### Scenario: First loaded render after navigation

- **WHEN** report B becomes available on the first render after report A
- **THEN** every editor and quick-add callback receives report B's current context in that render and no previous-render ref is observable

#### Scenario: Stale callback is invoked directly

- **WHEN** a callback captured under report A is invoked after report B is active
- **THEN** the generation mismatch is rejected locally and no draft array is merged or autosaved

### Requirement: Draft rows follow the server visible-text rule

The lead form MUST decide whether a draft row's required text is present with the same visible-text predicate that the shared `safeText` validation applies. A row whose required text is empty, whitespace-only or composed only of characters that `safeText` treats as invisible MUST stay local-only and MUST NOT enter the autosave payload; the remaining rows of the draft MUST still be saved. Editors MUST refuse optional text that is non-blank but has no visible characters (activity title override, activity description, item next step, pause reason) with a visible-content error and keep the entered value for correction; they MUST NOT silently replace it with an empty or default value. The client MUST NOT trim, normalize or remove characters from text it saves beyond existing blank handling.

#### Scenario: An invisible-only row does not block its neighbours

- **WHEN** a lead's draft contains one item whose text is only a zero-width space and one item with visible text
- **THEN** the autosave payload contains only the visible item
- **AND** the payload passes the server draft-save validation

#### Scenario: An invisible-only required field keeps a risk or decision local

- **WHEN** a risk or decision has visible text in some required fields and only invisible characters in another
- **THEN** the row is excluded from the payload and counted as a local-only row

#### Scenario: Visible multilingual text is saved verbatim

- **WHEN** an item's text contains Cyrillic, CJK, a joiner-based emoji and a decomposed accented letter
- **THEN** the payload carries the exact text and passes server validation

#### Scenario: Editors refuse invisible-only optional text

- **WHEN** a lead enters only invisible characters as an activity title, activity description, item next step or pause reason
- **THEN** the editor shows a visible-content error, keeps the entered text and does not save it
- **AND** the server rejects the same value if it is submitted
