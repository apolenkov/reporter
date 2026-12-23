## MODIFIED Requirements

### Requirement: Lead browser regression exercises real authoring and review flows

The Lead browser regression MUST exercise dev-login, report opening, canonical
Overview creation and progress editing, all applicable More actions, Product
and Activity status, create/edit/delete in every editable section, draft
persistence, visible input limits and any available limit dialog, submit,
reopen and immutable Previous content through the visible UI. A requested
control absent from the current source MUST be recorded explicitly rather
than created by this regression change. The Request changes scenario MUST
submit the Lead section, let a Head request changes with a reason in the same
test, and show that exact reason to the owning Lead. Lead Request reopen
approval and rejection scenarios MUST each include the Head's real response in
that same test and verify the resulting Lead editability or submitted state.
Previous's historical occurrence MUST remain immutable; an applicable
`Plan this work` action MAY create active work in the selected editable section
without changing that predecessor. When supported CLI controls can reproduce a
save failure, the regression MUST verify recoverable input and a successful
retry, and identify the injection. If that failure cannot be reproduced through
the selected CLI, the inventory MUST record the precise limitation without
claiming coverage or adding another browser adapter. Assertions MUST observe the
result through accessible UI, relevant network responses or a persisted
refetch, rather than count a click as success. Native Deadline editing MUST use
supported CLI keyboard controls on fresh scoped spinbutton references selected
by their actual ARIA ranges, and read back the label-associated control's ISO
value before saving. It MUST NOT assume English accessibility names or mutate
the DOM through a script. A published-lineage Lead scenario MAY use real
same-test Head period publication and reopen to establish that conditional
state without expanding into a general Head regression suite.
Item, Risk and Decision required-field validation and dirty-discard contracts
MUST be separate independently prepared cases. A failure in one editor MUST
NOT prevent exercising the other editors. The regression MUST retain strict
expected focus-restoration assertions and report an observed failure rather
than restore focus through test scripting or weaken the assertion.
The real section item-count constraint MUST be exercised through historical
prior-plan resolution against exactly 100 own section items. The composer MUST
show `The section has reached its item limit.`, retain the unsaved input and
leave saved work and historical content unchanged. An absent standalone
count-limit modal MUST NOT hide this existing UI rejection or the canonical
ItemEditDialog's separately covered 500-character validation.

#### Scenario: Head returns the Lead section with a reason

- **WHEN** the Lead submits and the Head requests changes with a valid reason
- **THEN** the owning Lead sees the reviewer's reason on the returned section
- **AND** the form is editable again according to the existing lifecycle rules

#### Scenario: Overview progress persists

- **WHEN** the Lead saves a Current or Next item through its Update progress editor
- **THEN** Overview shows the new state after saving and reloading
- **AND** Previous content remains unchanged and exposes no control that edits,
  moves, confirms or changes the status of its historical occurrence

#### Scenario: Historical replan preserves Previous

- **GIVEN** a Previous plan has no matching Current occurrence for its lineage
- **WHEN** the Lead uses its available Plan this work action
- **THEN** active work is created in the selected editable section
- **AND** the Previous occurrence and authoritative snapshot remain unchanged

#### Scenario: Head approves the Lead's reopen request

- **WHEN** the submitted Lead requests reopen and the Head approves it in the same test
- **THEN** the owning Lead can edit the returned section according to existing lifecycle rules
- **AND** the pending request disappears

#### Scenario: Head rejects the Lead's reopen request

- **WHEN** the submitted Lead requests reopen and the Head rejects it in the same test
- **THEN** the owning Lead's section stays submitted and read-only
- **AND** the pending request no longer offers a response

#### Scenario: A save response fails once through supported CLI controls

- **WHEN** a test reproducibly rejects one draft-save transport response through the selected CLI
- **THEN** the UI reports the failure without claiming the input is saved
- **AND** retrying against the real backend persists the retained input

#### Scenario: Historical resolution reaches the item-count limit

- **GIVEN** the owning Lead's editable section contains exactly 100 valid items
- **WHEN** the Lead saves a historical prior plan through its real outcome composer
- **THEN** its alert shows `The section has reached its item limit.` and the typed input remains
- **AND** cancellation and reload preserve the original saved section and immutable history

#### Scenario: One editor fails its focus-restoration contract

- **WHEN** the Item dialog's dirty-discard flow fails to return focus to its verified opener
- **THEN** its strict assertion records failure with observable evidence
- **AND** the Risk and Decision validation/discard cases prepare independent baselines and still execute
