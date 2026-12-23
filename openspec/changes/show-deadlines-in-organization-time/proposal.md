## Why

The server computes a default deadline in the organization's time zone, but the admin types and reads it in UTC, lists show a UTC date without a time, and letters carry a raw ISO string. A deadline near midnight shows the wrong day.

## What Changes

- Deadlines and reminder send times are shown on the organization's clock with the zone named: "Fri, Dec 25, 6:00 PM MSK". This covers the period list, the reminder cards and deliveries, the head dashboard and both letters.
- The period dialog takes the deadline on the same clock. The API and the database keep UTC.
- Letters write report periods and days as dates of the reader's language. Payloads already queued are readable as they are.
- English dates have one form, en-US.

## Out of scope

- Moments that follow the reader's own clock, such as "saved at".
- A period's first and last day, which are calendar days without a zone.

## Impact

`packages/shared` time helpers and an optional `organizationTimeZone` in the weekly read model; `apps/api` letters and weekly report read; `apps/web` admin periods, reminders and dashboard. No database migration.
