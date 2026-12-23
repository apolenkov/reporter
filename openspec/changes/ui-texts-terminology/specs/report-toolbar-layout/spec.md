## MODIFIED Requirements

### Requirement: Document actions render on the page header line; the toolbar holds the context-control bar

Report document actions MUST occupy the header action group and context controls one bordered toolbar row. Lead completion actions MUST render only in the header action group; there is no bottom rail or other second completion surface. Completion actions MUST use Retry-only autosave recovery, not a permanent Save/Add cluster. The context toolbar MUST NOT become a second document-action surface. Head form view MUST be labeled Report, independently of its Read/Review interaction mode.

#### Scenario: the lead surface splits across the header and the toolbar

- **WHEN** a lead opens an editable report with archived history
- **THEN** the header offers Fill from and eligible completion actions, with Retry only during autosave recovery
- **AND** the single context row holds period navigation, archived filter, Report chat, Mine/Everyone scope, and Report/Slides mode
- **AND** Report Overview has no collapse-all control and no permanent manual Save

#### Scenario: the lead scrolls past the header

- **WHEN** a lead scrolls an editable report so the header leaves the viewport
- **THEN** no completion rail or bottom Submit card appears
- **AND** Submit stays in the header action group

#### Scenario: the lead slides surface shows density and fullscreen in the trailing slot

- **WHEN** a lead opens Slides
- **THEN** the context toolbar trailing slot shows Document/Presentation density and fullscreen

#### Scenario: the head surface splits across the header and the toolbar

- **WHEN** a head opens review for an open period
- **THEN** PDF export and Publish occupy the header action group
- **AND** period navigation, archived filter, Product/Leads scope, and Report/Slides mode occupy the single context row

#### Scenario: a published head period offers move-to-archive as a document action

- **WHEN** a head views a period eligible for Move this report to the archive
- **THEN** Archive remains a header document action separate from the context archive filter

#### Scenario: document and presentation controls follow the same split

- **WHEN** report controls are composed
- **THEN** Submit, Publish, Fill from, PDF export, Archive, and any eligible save/retry action stay outside the context bar
- **AND** period, archived filter, scope, mode, density, and fullscreen stay in that bar even if a setting is persisted

### Requirement: The lead report actions stay disabled while an unsaved update is open

While the Lead form has an unsaved update open, the report header MUST
disable the report actions fieldset, including `Request reopen` when
present. The fieldset MUST show the hint "Save or discard the open change
before using report actions." while pending input keeps the actions
disabled. Disabling the actions MUST NOT discard the update's entered data.
The header badges continue to follow "Lead read-only state is stated in the
header".

#### Scenario: an open update disables the report actions

- **WHEN** the lead opens an unsaved update in the Overview
- **THEN** the report actions fieldset and its controls, including `Request reopen` when present, are disabled
- **AND** the hint "Save or discard the open change before using report actions." is shown next to the actions

#### Scenario: saving or cancelling the update restores the report actions

- **WHEN** the lead saves or cancels the open update
- **THEN** pending input no longer disables the fieldset, and each action follows its own availability rules
- **AND** the report actions hint disappears

#### Scenario: the entered update data survives while the actions are disabled

- **WHEN** an open update keeps the report actions disabled
- **AND** the lead has entered text into the update
- **THEN** the entered text remains in the open update
