## ADDED Requirements

### Requirement: Admin entity reads expose the stored version marker

Admin snapshot reads (`admin.snapshot` users, groups, and products) and
`projectActivity.list` MUST return each row's stored `updatedAt` value as its
version marker. The value MUST come from the existing database column; no new
migration may be added. Legacy snapshot payloads without the field MUST remain
restorable.

#### Scenario: Snapshot lists carry versions

- **WHEN** an administrator loads `admin.snapshot`
- **THEN** every user, group, and product row includes its stored `updatedAt`
- **AND** the row's editable fields are unchanged

#### Scenario: Activity list carries versions

- **WHEN** an administrator loads `projectActivity.list`
- **THEN** every activity row includes its stored `updatedAt`

### Requirement: Admin edits, archive, and restore reject a stale version

Admin writes `admin.saveUser`, `admin.saveProject`, `admin.saveReportingGroup`,
`admin.archiveReportingGroup`, `admin.deleteProject`, `admin.deactivateUser`,
`admin.activateUser`, `projectActivity.update`, and `projectActivity.archive`
MUST accept an optional `expectedUpdatedAt` input. When it is present, the
write MUST change the target row only when its stored `updatedAt` equals the
supplied value, using one conditional `UPDATE` inside the write's existing
transaction; the server MUST NOT compare a previously read row and then write
unconditionally. A mismatch MUST fail the whole write with a `CONFLICT` error
whose message is the shared stable record-changed message, leaving the first
administrator's data intact. A matching value MUST pass and advance `updatedAt`.
When the field is omitted, the previous behaviour MUST remain so tabs opened
before this version keep working. Side actions that only touch related rows
(such as group product edges, group heads, or activity lead attachments) MUST
NOT change these rows' `updatedAt`.

#### Scenario: Stale edit is rejected and the first edit stays intact

- **GIVEN** two administrators loaded the same user, product, group, or activity with the same version
- **WHEN** the first saves and the second saves with the older version
- **THEN** the second call fails with `CONFLICT` and the stable record-changed message
- **AND** the stored row keeps the first administrator's values and version
- **AND** a retry using the fresh version succeeds

#### Scenario: Archive and restore use the same rule

- **GIVEN** an administrator opened an archive or restore confirmation with a row version
- **WHEN** another administrator changed the row before the confirmation is sent
- **THEN** the archive or restore is rejected with `CONFLICT` and changes nothing
- **AND** sending it again with the fresh version succeeds

#### Scenario: An old tab without a version still saves

- **GIVEN** a client sends a save, archive, or restore without `expectedUpdatedAt`
- **WHEN** the target row exists
- **THEN** the write behaves as before this change

### Requirement: Admin edit dialog preserves the draft on a version conflict

When saving an existing user, product, group, or activity fails with the stable
record-changed conflict, the admin edit dialog MUST stay open with the typed
draft data intact and MUST show the message "Запись изменил другой
администратор" with two actions: "Показать свежие данные" and "Отмена". Loading
fresh data MUST ask for confirmation when the form differs from the opened
values, then replace the form and version with the fresh server row. It MUST
NOT overwrite the draft automatically. Cancel MUST close the dialog without
saving; when the form differs from the opened values it MUST ask first, as every
other way out of the dialog does.

#### Scenario: Conflict keeps the entered text

- **GIVEN** an edit dialog is open and the administrator changed a field
- **WHEN** Save fails with the record-changed conflict
- **THEN** the dialog remains open with the entered text preserved
- **AND** the top shows "Запись изменил другой администратор" with "Показать свежие данные" and "Отмена"

#### Scenario: Loading fresh data asks before replacing an edited draft

- **GIVEN** the conflict banner is shown and the form differs from the opened values
- **WHEN** the administrator chooses "Показать свежие данные"
- **THEN** a confirmation asks before the draft is replaced
- **AND** confirming loads the fresh row and its version into the form
- **AND** the next Save sends the fresh `expectedUpdatedAt`

#### Scenario: A failed reload keeps the draft

- **GIVEN** the administrator confirmed loading the fresh row
- **WHEN** the server read fails
- **THEN** the dialog stays open with the entered text and says the fresh data could not be loaded

#### Scenario: A version belongs to one open dialog

- **GIVEN** an administrator has just created or saved a group
- **WHEN** the administrator opens the dialog for another group
- **THEN** its save never carries the version of the previous group

#### Scenario: Cancel closes without saving

- **GIVEN** the conflict banner is shown and the form equals the opened values
- **WHEN** the administrator chooses "Отмена"
- **THEN** the dialog closes and no save is sent

#### Scenario: Cancel asks before dropping typed text

- **GIVEN** the conflict banner is shown and the form differs from the opened values
- **WHEN** the administrator chooses "Отмена"
- **THEN** a confirmation asks before the draft is discarded
- **AND** choosing to keep editing leaves every typed value in place

### Requirement: A refused one-click action refreshes the list

Archive, restore, deactivation, and activation have no open form to reload. When
one of them fails with the stable record-changed conflict, the web MUST refresh
the list, close the confirmation, and tell the administrator to check the record
and repeat the action.

#### Scenario: The repeated action carries the fresh version

- **GIVEN** another administrator changed a listed row
- **WHEN** archive, restore, deactivation, or activation of that row is refused as stale
- **THEN** a notification names the reason and the list is loaded again
- **AND** repeating the action sends the refreshed version
