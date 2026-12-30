## ADDED Requirements

### Requirement: A development reset replaces data without dropping the schema

The development reset MUST check migration status before running a guarded seed profile. It MUST retain the database schema, migration history and extensions. The existing dev-only, target, consent and single-operation checks still apply.

#### Scenario: Reset a migrated training database

- **GIVEN** an eligible local training database and a development role that can read migration history and replace application rows
- **WHEN** the operator confirms the minimal or demo dataset
- **THEN** the profile clears prior data and loads the selected dataset without requesting schema ownership
- **AND** the dialog and its two buttons keep their bounds while the request is pending

#### Scenario: A reset cannot start

- **WHEN** the migration status check fails
- **THEN** the seed profile does not start
- **AND** the operator sees a localized error without server diagnostics
- **AND** reopening the confirmation clears that error
