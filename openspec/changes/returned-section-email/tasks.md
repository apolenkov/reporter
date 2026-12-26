# Tasks

## 1. Requirements

- [x] 1.1 Delta spec for the opt-in returned-section letter, deduplication, skip rules, retries and localized naming.

## 2. Shared and Prisma

- [x] 2.1 Add `AppSettings.notifyLeadOnReturnedSection` with a false default and a hand-written additive migration.
- [x] 2.2 Add the returned-section email payload schema, queue job envelope and Prisma `ReturnedSectionEmail` outbox with dedupe identity.
- [x] 2.3 Validate and generate the Prisma client with the dummy `DATABASE_URL`.

## 3. API

- [x] 3.1 Render the letter in the shared HTML layout in Russian and English with period, reviewer, full escaped reason, button and plain-text link/reason.
- [x] 3.2 After a committed `changes_requested` verdict, enqueue the letter when the setting is on; log and swallow queue or notification failures.
- [x] 3.3 Reuse the email-reminder queue retry/claim/sent/failed mechanism and reaper; dedupe by section return; skip inactive, address-less, self-returned and resubmitted cases.
- [x] 3.4 Persist and return the new setting through the admin settings queries.
- [x] 3.5 Add localized action-log naming for the returned-section mail.

## 4. Web

- [x] 4.1 Add the notifications switch with a one-line description of what is sent, in Russian and English.
- [x] 4.2 Save the switch together with the rest of the notification settings and keep the same unsaved-edit protection.

## 5. Tests and verification

- [x] 5.1 Add API unit and integration tests for rendering, trigger, dedupe, skip rules, failures, retry lifecycle and settings.
- [x] 5.2 Add shared schema tests and web tests for the notifications switch, localization and save payload.
- [x] 5.3 Run targeted web and API tests, eslint on changed files, web typecheck, prettier and `openspec validate returned-section-email --strict`.

## 6. Fit to the current base

- [x] 6.1 Answer the reviewer without waiting for the email queue.
- [x] 6.2 Drop a queued letter when the setting is off at send time.
- [x] 6.3 Name the author role "reporter" in the English interface texts.
- [x] 6.4 Add the browser journey from the lead's record through return and publication to the viewer.
- [ ] 6.5 Run the browser journey in the full run before the merge.
- [x] 6.6 Write the outbox row before answering, send to the current address, drop a superseded return and log a lost action record.
- [x] 6.7 Make the request-changes hint true when the letter is on: it and the requirement in `lead-sees-returned-section` no longer say the reporter learns about the note only by opening the report.
- [x] 6.8 Read the reviewer's verdict when the letter is claimed: drop the letter after any later verdict and send the reason the verdict has then.
- [x] 6.9 Queue a failed letter again when the same version is returned anew.
- [x] 6.10 Let the recovery sweep skip a row with an unreadable payload, and keep mail addresses out of logged and stored delivery errors.
- [x] 6.11 Count the waiting time from the last change of the row, close unreadable rows, and keep mail addresses out of the queue, the Jobs tab and error reports.
- [x] 6.12 Journal the letter's action-log success when the row turns sent, not when it is queued.
