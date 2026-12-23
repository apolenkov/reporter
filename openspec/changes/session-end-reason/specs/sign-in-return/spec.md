## ADDED Requirements

### Requirement: The sign-in page says that the session ended

When the sign-in page is opened with a return address after a session has ended, it MUST
say that the session ended, in the language of the interface. It MUST say so when the
address carries `reason=session-ended`, and also when this browser was signed in and
nobody has pressed sign-out since. `session-ended` MUST be the only accepted value of
`reason`; any other value MUST be ignored. A browser that was never signed in, and one
whose person signed out, MUST NOT be told that a session ended. Typed report text MUST NOT
be stored or restored for this.

#### Scenario: A page is reloaded after the session has ended

- **WHEN** a signed-in person reloads a page after the cookie of the session is gone
- **THEN** the sign-in page says that the session ended

#### Scenario: A request of an open page is refused

- **WHEN** a request is answered with 401 on an open page
- **THEN** the sign-in page opens with `reason=session-ended` and says that the session ended

#### Scenario: A first visit

- **WHEN** a browser that was never signed in asks for a protected page
- **THEN** the sign-in page offers to open that page after sign-in and names no ended session

#### Scenario: A person signed out

- **WHEN** a person presses sign-out and later asks for a protected page
- **THEN** the sign-in page names no ended session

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
