## 1. Shared contracts

- [x] 1.1 Add the stable record-changed message and next-version helper to the shared admin package.
- [x] 1.2 Expose optional `updatedAt` on admin user, group, product, and activity reads; add optional `expectedUpdatedAt` to their save, update, archive, and restore inputs.

## 2. Server writes

- [x] 2.1 Make user edit, deactivate, and activate conditional on `expectedUpdatedAt` inside the existing transaction and map a mismatch to `CONFLICT`.
- [x] 2.2 Make group save and archive conditional on `expectedUpdatedAt` and return the fresh row on success.
- [x] 2.3 Make product save and archive conditional on `expectedUpdatedAt`, including the project assignment reconciliation transaction.
- [x] 2.4 Make activity update and archive conditional on `expectedUpdatedAt` in the project-activity transaction and return the fresh row.
- [x] 2.5 Return the stored `updatedAt` from snapshot reads and the activity list.

## 3. Web dialogs

- [x] 3.1 Detect the stable record-changed conflict in admin mutations and keep the edit dialog open with its draft.
- [x] 3.2 Show the conflict banner with "Запись изменил другой администратор", "Показать свежие данные", and "Отмена" in the shared admin entity dialog.
- [x] 3.3 Ask before replacing an edited draft, load the fresh row and version on confirmation, and close without saving on cancel.
- [x] 3.4 Send `expectedUpdatedAt` from user, product, group, and activity edit, archive, and restore actions.
- [x] 3.5 Refresh the list after a stale one-click action and keep the draft when the fresh read fails.
- [x] 3.6 Keep the saved group version inside one open dialog.

## 5. Stage assignments

- [x] 5.1 Refuse a stage save or removal made over a different assignee, including the recovery write after a lost unique-key race.
- [x] 5.2 Send the seen assignee from the stage editor, reload after a refusal and keep the refused pick.
- [x] 5.3 Add unit, router and web tests, and an integration race test that needs the test database.

## 4. Tests and checks

- [x] 4.1 Add server unit tests for matching, stale, and missing-version writes plus an integration race test for the four entity edits.
- [x] 4.2 Add web tests for the conflict banner, preserved input, confirmation, fresh reload, and new expected version on retry.
- [x] 4.3 Run focused tests, eslint, typecheck, prettier, and `openspec validate admin-edits-do-not-overwrite --strict`.
