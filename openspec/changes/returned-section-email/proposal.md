# Returned-section email to the lead

## Why

A head returns a section for changes, but the lead only finds out after opening the report. The lead needs one clear message with the reason and a direct link, while organizations must be able to leave this letter off because it goes to real people.

## What Changes

- Add the organization setting `AppSettings.notifyLeadOnReturnedSection`, off by default, and a switch in Settings → Notifications in Russian and English that says what the letter contains.
- Add an opt-in letter to the section lead when a reviewer posts a `changes_requested` verdict: the period, who returned it, the full escaped reason and an "Open report" button to the section URL.
- Queue the letter only after the verdict is committed, through the existing `email-reminder` queue, renderer and retry path. A queue or mail failure is logged and never cancels or surfaces as a verdict error.
- Record one `ReturnedSectionEmail` outbox row per section return so a repeated request does not send a second letter, while a new return after resubmission does. A repeated return whose letter failed queues that letter again.
- Take the reason from the stored verdict when the letter is claimed for sending, so every retry carries the latest reason.
- Do not send to a deactivated lead, a lead without an address, the reviewer themselves, or when, by the time the worker sends, the section is already submitted again or a later verdict, approval included, has replaced the return.
- Skip an unreadable outbox row in the recovery sweep and keep mail addresses out of logged and stored delivery errors.
- Name the new action/log record in the action-log dictionaries in both languages.

## Non-goals

- Changing the request-changes verdict rules, access rules or reminder rules.
- Sending a letter on a head's plain revoke action.
- Adding a new queue, worker, service class or mail library.

## Impact

- Shared schema: `AppSettings`, returned-section queue payload and queue job envelope.
- Prisma: `AppSettings.notifyLeadOnReturnedSection`, `ReturnedSectionEmail` outbox and one migration.
- API: email renderer/copy, email-reminder processor, reminders service/repository and reaper, review verdict trigger and admin settings queries.
- Web: notifications settings sub-tab, ru/en dictionaries and tests.
