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

### Requirement: Typed input is used again only by the same person with the same rights

A tab MUST keep typed input only in memory. It MUST go on using it only while the
observed person, role, reporting group, viewer access, stage assignments, activity and
authorship are the ones it was typed under and no own section seen before is gone. On
any other observation, including no session, the tab MUST drop all typed input and its
private caches by reloading the document, without a "leave the page?" prompt and without
sending the input. It MUST NOT keep part of it record by record. A later answer MUST NOT
undo a started reload. A renamed group or person and a new own section are not a change.
The tab MUST observe access on every focus, after a refusal for changed access and when
another tab announces other access.

#### Scenario: The same person signs in again in another tab

- **GIVEN** a tab with unsaved text
- **WHEN** the same person with the same rights signs in again in another tab and returns
- **THEN** the text is still there and its save is accepted

#### Scenario: Another person signs in

- **GIVEN** a tab with text typed by one person
- **WHEN** another person signs in in the same browser and the tab observes it
- **THEN** the page is reloaded and none of the text or cached private data is left
- **AND** the text is not saved under anyone

#### Scenario: A right changes

- **GIVEN** a tab with unsaved text
- **WHEN** the role, group, viewer access, stage assignment or activity of the person
  changes, or an own section is removed
- **THEN** all typed input of the tab is dropped, also of records the person may still edit

#### Scenario: The check of the session fails

- **WHEN** `auth.me` cannot be read
- **THEN** the page and its input stay until an answer arrives

### Requirement: A request made under other access is refused

Every tRPC request of a tab MUST carry the access mark the tab first observed. A
protected procedure MUST refuse with 412, before the input is used or anything is
written, a request whose mark differs from that of the present session, and a mutation
of a cookie session without a mark. The mark MUST be computed from the database, MUST
NOT be part of the token, and `auth.me` MUST NOT be stored by a cache.

#### Scenario: A save overtakes the answer about the new person

- **GIVEN** a tab of one person while the cookie already belongs to another
- **WHEN** the autosave of the tab is sent before the tab learnt about the change
- **THEN** the answer is 412 and nothing is written

#### Scenario: A write without a mark

- **WHEN** a mutation of a cookie session arrives without `X-Access-Mark`
- **THEN** the answer is 412 and nothing is written
