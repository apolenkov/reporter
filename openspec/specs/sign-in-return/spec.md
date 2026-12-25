# sign-in-return Specification

## Purpose

Tell a returning person why sign-in appeared: the sign-in page says that the
session ended, and sign-in leads back to the requested page through a strictly
validated in-app path.

## Requirements

### Requirement: The sign-in page says that the session ended

When the sign-in page is opened with a return address, it MUST say that the session ended,
in the language of the interface, in two cases: the address carries
`reason=session-ended`; or this browser was signed in, since then nobody has pressed sign-out
and it has not opened the sign-in address without a return address while there was no session,
and the session check has answered that there is no session. With the developer sign-in,
which answers with a session also without a cookie, any answer of the check counts.
`session-ended` MUST be the only accepted value of `reason`; any other value MUST be
ignored.

Without `reason=session-ended` in the address the page MUST NOT say that a session ended to
a browser that was never signed in or whose person signed out, before the session check
answers, after it has failed, or while the session is alive, except with the developer sign-in.
Typed report text MUST NOT be stored or restored for this.

#### Scenario: A page is reloaded after the session has ended

- **WHEN** a signed-in person reloads a page after the cookie of the session is gone
- **THEN** the sign-in page says that the session ended

#### Scenario: A request of an open page is refused

- **WHEN** a request is answered with 401 on an open page
- **THEN** the sign-in page opens with `reason=session-ended` and says that the session ended

#### Scenario: A signed-in person opens the sign-in address again

- **WHEN** a person with a live session opens the sign-in page with a return address and no reason
- **THEN** the sign-in page names no ended session, except with the developer sign-in

#### Scenario: The session check gives no answer

- **WHEN** the session check is still running or has failed and the address has no reason
- **THEN** the sign-in page names no ended session

#### Scenario: A first visit

- **WHEN** a browser that was never signed in asks for a protected page
- **THEN** the sign-in page offers to open that page after sign-in and names no ended session

#### Scenario: A person signed out

- **WHEN** a person presses sign-out and later asks for a protected page
- **THEN** the sign-in page names no ended session

#### Scenario: Sign-out pressed before the page script is ready

- **WHEN** the browser itself posts the sign-out form and opens the sign-in address without a
  return address, and the session check answers that there is no session
- **THEN** a later request for a protected page names no ended session

#### Scenario: The plain sign-in address after an ended session

- **WHEN** the session has ended, the person opens the sign-in address without a return address,
  the session check answers that there is no session, and they later ask for a protected page
- **THEN** the sign-in page names no ended session

#### Scenario: Another tab after sign-out

- **WHEN** a person signs out in one tab and a request of a page open in another tab is refused
- **THEN** that tab opens the sign-in page with `reason=session-ended` and says that the session
  ended, because its own request was refused

### Requirement: Sign-in leads back to the requested page

After sign-in the person MUST get the page they asked for, with its query parameters. The
return address MUST be accepted only as a path of the application that starts with one
slash. A value with a scheme or a host, one that starts with `//` or a backslash, also
after its dot segments are resolved, and one whose path holds an encoded slash, backslash
or percent sign MUST be refused, and the home page of the role is opened instead. The
developer sign-in button MUST lead back in the same way.

#### Scenario: A page with tab parameters

- **WHEN** a person is asked to sign in on a page with a tab in its query
- **THEN** after sign-in the same tab opens

#### Scenario: A foreign return address

- **WHEN** the return address leads to another site, directly or in an encoded form
- **THEN** it is dropped and the home page of the role opens
