## ADDED Requirements

### Requirement: AI screens confirm before dropping unsaved input

The current feature selection MUST be the feature shown by the editor, including
the first catalog feature when the URL omits its feature key. Switching between
the AI Provider and Features tabs, or selecting another feature while the prompt
editor holds unsaved instructions, MUST ask for confirmation with the shared
confirmation dialog. Selecting the already shown feature or active tab MUST NOT
ask and MUST keep the edits. Cancelling MUST keep the current tab or feature and
its input. Confirming MUST complete the switch and discard the old input. A
clean provider form or prompt editor MUST switch without a question.

#### Scenario: Leave a changed provider form

- **GIVEN** an admin edited the AI provider form without saving
- **WHEN** the admin selects the Features tab
- **THEN** a confirmation dialog asks before discarding the edits
- **AND** the Provider tab stays active while the dialog is open

#### Scenario: Keep editing provider input

- **WHEN** the admin cancels the AI discard confirmation
- **THEN** the Provider tab stays active with the edited values

#### Scenario: Leave a changed prompt editor

- **GIVEN** an admin edited a feature prompt without saving a draft
- **WHEN** the admin selects another feature or the Provider tab
- **THEN** a confirmation dialog asks before discarding the prompt edits
- **AND** cancelling keeps the edited prompt in place

#### Scenario: Confirm discarding the prompt edits

- **WHEN** the admin confirms the AI discard dialog
- **THEN** the requested feature or tab becomes active
- **AND** the unsaved prompt instructions are not carried to the new feature

#### Scenario: Selecting the resolved current feature

- **GIVEN** the URL omits `aiFeature` and the first catalog feature is shown
- **WHEN** the admin edits its prompt and selects that same feature
- **THEN** no confirmation dialog appears
- **AND** the edited prompt stays in place
- **AND** selecting another feature does ask for confirmation

### Requirement: AI Provider and prompt draft saves require a change

The AI Provider `Save draft` action and the prompt `Save Draft` action MUST be
unavailable while the current form values equal the saved provider revision or
the selected prompt revision and MUST expose a short reason that there are no
changes to save. Editing a value or entering a credential makes the action
available; returning the prompt text to the selected revision makes it
unavailable again. As exceptions named here, `Save draft` stays available
unchanged when no provider revision exists yet (first setup) and when the
observed provider revision is `failed`, so the first draft or a new draft that
retains its stored credential can still be created.

#### Scenario: Provider revision opens unchanged

- **WHEN** the admin opens edit mode for an active provider revision without
  changing a field
- **THEN** Save draft is disabled and explains that there are no changes to save
- **AND** changing a field enables Save draft

#### Scenario: Prompt revision opens unchanged

- **WHEN** the admin opens a feature prompt without editing its text
- **THEN** Save Draft is disabled and explains that there are no changes to save
- **AND** editing the text enables Save Draft
- **AND** restoring the original text disables it again

#### Scenario: Saving without edits stays meaningful

- **GIVEN** no provider revision exists yet, or the observed revision failed
- **WHEN** the admin has not changed any provider field
- **THEN** Save draft remains available
