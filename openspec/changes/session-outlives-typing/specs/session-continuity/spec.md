## ADDED Requirements

### Requirement: Work on the page renews the session until the sign-in ends

A protected page MUST ask for renewal when it is opened, and a page opened in a
background tab when it is first seen. Once the session lasts to the end of the sign-in
the page MUST NOT ask again, except on becoming visible or focused after it has warned or
the known end has passed, at most once a minute. While the sign-in outlasts the session it MUST ask at
most once in ten minutes, and in the last five minutes of the session at most once a
minute, and only when the person has typed, pressed or scrolled since the last renewal.
Background requests MUST NOT renew the session. Several tabs MUST
renew one at a time and share the result; without the browser features for that a tab
MUST work on its own. Until the page knows when the session ends it MUST ask again
every minute while it is seen, because without that time it cannot warn. After a 403 it
MUST NOT ask again by itself. After a 401 it MUST NOT ask by timer or activity; while
`auth.me` still has the same mark it MUST ask when it becomes visible or focused, at most
once a minute, also when the end is not known. This rule has priority over the others of
this requirement. Signing out MUST wait for a renewal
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

#### Scenario: A tab missed the new end

- **GIVEN** a tab that warned about the end while the person signed in again elsewhere and
  the tab heard nothing
- **WHEN** it becomes visible or gets focus
- **THEN** it asks for renewal, at most once a minute, and warns by the new end

#### Scenario: Renewal answered 401 while the session lives

- **GIVEN** a tab whose renewal got 401 and whose `auth.me` has the same mark
- **WHEN** it becomes visible or gets focus
- **THEN** it asks for renewal once a minute at most, and by no timer or activity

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
MUST ask to save and sign in again, MUST link to the sign-in page in a new tab, where a
live session does not send the person back, and MUST NOT offer to go on. A successful renewal,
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
- **THEN** the message asks to save and sign in again, with a link that opens the sign-in
  page in a new tab and without a button to go on

#### Scenario: The person signs in again from the warning

- **GIVEN** unsaved text and the warning about the end of the sign-in
- **WHEN** the person follows the link and signs in before the end with the same rights
- **THEN** the first tab keeps the text, loses the warning and saves it

#### Scenario: Renewal is refused

- **GIVEN** a sign-in that outlasts the session
- **WHEN** the person chooses to go on, the answer is 401 and `auth.me` still names the
  same access
- **THEN** the message stays, the page is not reloaded and the typed text stays

### Requirement: Typed input is used again only by the same person with the same rights

A tab MUST keep typed input only in memory. It MUST go on using it only while the
observed person, role, reporting group, viewer access, stage assignments, led products
and activities, authored sections and activity are the ones it was typed under. On any
other observation, including no session, a 412 for changed access from a request or a
renewal, server data with another owner mark, and another tab announcing other access or a sign-out, the tab MUST at once
unmount the page and only then leave the document, without a "leave the page?" prompt and
without sending the input, and MUST remove the stored PDF job ids. It MUST NOT keep part
of the input record by record. A later answer MUST NOT undo this. A renamed group or
person is not a change. A right taken away and given back between two observations is
accepted as no change: the rights are the same as when the text was typed. The tab MUST
ask for `auth.me` after a 401 of a request or a renewal and drop only when the answer has no
session or another mark. A stored PDF job id MUST also be removed on an explicit sign-out
and when read under another mark. A tab MUST also observe access when it becomes visible, on window focus, on `pageshow` and after a
mutation refused with 403 or 404.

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
- **WHEN** the role, group, viewer access, stage assignment, led product or activity,
  authored sections or activity of the person changes
- **THEN** all typed input of the tab is dropped, also of records the person may still edit

#### Scenario: A deactivated person

- **GIVEN** a tab with unsaved text
- **WHEN** the person is deactivated, the next request is answered with 401 and `auth.me`
  names no session
- **THEN** the page is unmounted first and the tab then goes to the sign-in page without a
  "leave the page?" prompt

#### Scenario: One request is answered with 401 while the session lives

- **GIVEN** a tab with unsaved text
- **WHEN** a request is answered with 401 and the new `auth.me` has the same mark
- **THEN** nothing is dropped and the save can be repeated

#### Scenario: A record save or a discussion read gets 401

- **WHEN** a record save or the read of a discussion is answered with 401 and `auth.me`
  has the same mark
- **THEN** the save can be repeated and the typed reply stays

#### Scenario: A sign-out in another tab

- **WHEN** the person signs out in one tab
- **THEN** the other tabs are told and drop their input without waiting for `auth.me`

#### Scenario: A right taken away and given back unseen

- **WHEN** a right is removed and restored before the tab observes access again
- **THEN** the input stays, because the rights are those it was typed under

#### Scenario: The check of the session fails

- **WHEN** `auth.me` cannot be read and nothing else reports a change
- **THEN** the page and its input stay until an answer arrives

### Requirement: A request made under other access is refused

A document MUST NOT send a protected tRPC operation before `auth.me` has
answered, and every later one MUST carry the access mark first observed, also in server
rendering. Server data whose mark is not the document mark MUST NOT enter the browser
cache. A protected procedure MUST refuse with 412, after authentication and before the
role check, the input or any write, every query or mutation of a cookie session with a
mark that does not carry the same mark. The mark MUST be computed from the database, MUST
NOT be part of the token, and `auth.me` MUST NOT be stored by a cache.

#### Scenario: A save overtakes the answer about the new person

- **GIVEN** a tab of one person while the cookie already belongs to another
- **WHEN** the autosave of the tab is sent before the tab learnt about the change
- **THEN** the answer is 412 and nothing is written

#### Scenario: The server render answers who is signed in

- **WHEN** the `auth.me` of the server render enters the browser cache and no request for
  it is sent
- **THEN** the document mark is fixed and the held operations are sent with it

#### Scenario: The person changes while a page is opening

- **GIVEN** a document that has not yet received `auth.me`
- **WHEN** another person signs in before it arrives
- **THEN** the document holds only data read under the mark it fixes

#### Scenario: A request without a mark

- **WHEN** a query or mutation of a cookie session arrives without `X-Access-Mark`
- **THEN** the answer is 412 and nothing is read or written
