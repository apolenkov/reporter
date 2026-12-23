## ADDED Requirements

### Requirement: Work on the page renews the session until the sign-in ends

A protected page MUST ask for renewal when it is opened, and a page opened in a
background tab when it is first seen. Once the session lasts to the end of the sign-in
the page MUST NOT ask again. While the sign-in outlasts the session it MUST ask at
most once in ten minutes, and in the last five minutes of the session at most once a
minute, and only when the person has typed, pressed or scrolled since the last renewal.
Background requests MUST NOT renew the session. Several tabs MUST
renew one at a time and share the result; without the browser features for that a tab
MUST work on its own. Until the page knows when the session ends it MUST ask again
every minute while it is seen, because without that time it cannot warn; after a final
refusal, 401 or 403, it MUST NOT ask again by itself. Signing out MUST wait for a renewal
under way in any tab, so that a renewed cookie never replaces the cleared one.

#### Scenario: A lead types until the sign-in ends

- **GIVEN** a sign-in that lasts one hour, as long as a session
- **WHEN** a lead opens a report right after signing in and types without a break
- **THEN** the page asks for renewal once and not again
- **AND** it warns five minutes before the hour is over

#### Scenario: A renewal failed shortly before the end

- **GIVEN** a sign-in that outlasts the session
- **WHEN** the last renewal failed with less than ten minutes left and the person works on
  in an open dialog
- **THEN** in the last five minutes the page asks again within a minute of that work

#### Scenario: A computer is left open

- **WHEN** nobody uses the page for an hour
- **THEN** the session ends although the page kept polling

#### Scenario: Two tabs are due at once

- **WHEN** two tabs of one person are due for renewal at the same time
- **THEN** one request is sent and both tabs know the new end

#### Scenario: A person signs out while another tab renews

- **WHEN** a renewal is under way in one tab and the person signs out in another
- **THEN** the sign-out is sent after the answer to the renewal and no session is left

### Requirement: The end of a session is announced five minutes ahead

Five minutes before the session ends the page MUST show a message with the time on the
organization's clock with its zone label, in the language of the interface. The message MUST be a status, MUST
NOT take the focus and MUST stay usable above an open dialog, side sheet or record
editor without closing it. While
the sign-in has time left the message MUST offer to go on; when the sign-in itself ends it
MUST ask to save and sign in again and MUST NOT offer to go on. A successful renewal,
also from another tab, MUST remove the message.

#### Scenario: The person goes on

- **GIVEN** a sign-in that outlasts the session
- **WHEN** the message is shown and the person chooses to go on
- **THEN** the session is renewed, the message disappears and the typed text stays

#### Scenario: Renewal is unavailable for a while

- **WHEN** the server cannot renew the session but names the end of the present one
- **THEN** the message still appears five minutes before that end

#### Scenario: The sign-in ends

- **WHEN** five minutes remain until one hour after the sign-in
- **THEN** the message asks to save and sign in again, without a button

#### Scenario: Renewal is refused

- **GIVEN** a sign-in that outlasts the session
- **WHEN** the person chooses to go on and the answer is 401
- **THEN** the message stays, the page is not reloaded and the typed text stays
