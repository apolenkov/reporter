## MODIFIED Requirements

### Requirement: Logout is stateless and does not revoke the session JWT

Logout MUST clear the client-side session cookie and MUST record the sign-in
identifier of the token as ended, so that no copy of the token can be renewed. The
record MUST last until the sign-in ends. Logout MUST NOT be relied upon to
invalidate the signed JWT itself: a token copied out of the cookie before logout
remains usable until its own expiry, at most 1 hour. When the record cannot be
written, logout MUST still clear the cookie, and the failure MUST be logged without
personal data. This requirement records the remaining hour as accepted, not as a
defect.

#### Scenario: A copied token outlives a logout

- **GIVEN** a valid session JWT copied out of the cookie before the user
  logs out
- **WHEN** the user then logs out, clearing their browser's session cookie
- **THEN** the copied token still passes verification and can still
  establish a session until its original expiry, at most 1 hour away

#### Scenario: A copied token is not renewed after logout

- **GIVEN** a valid session JWT copied out of the cookie before the user logs out
- **WHEN** the user has logged out and renewal is asked with the copy
- **THEN** the answer is 401 and no session cookie is set

#### Scenario: Redis is down during logout

- **WHEN** the user logs out and the record cannot be written
- **THEN** the session cookie is cleared and the person leaves as usual
- **AND** the log entry holds no token, name or email

## ADDED Requirements

### Requirement: A session is renewed only until the sign-in ends

A sign-in MUST last one hour, and renewal MUST NOT move its end. Session renewal MUST
issue a new token only for a person admitted by the same session gate as every other
request. The token MUST carry the time and the identifier of the original sign-in, and
renewal MUST copy both unchanged. A token MUST live at most one hour and MUST NOT
outlive the sign-in; the cookie MUST live as long as the token. The role, the group and the section of the new token MUST come from the
database, and it MUST NOT carry the group list of a viewer or the organization.

#### Scenario: An active person is renewed

- **GIVEN** a valid session whose sign-in was fifty minutes ago
- **WHEN** the page asks for renewal
- **THEN** the new token and its cookie are valid for the remaining ten minutes
- **AND** its sign-in time and identifier are the same as before
- **AND** the answer names one hour after the sign-in as the end of both the session
  and the sign-in

#### Scenario: Renewal is asked again and again

- **WHEN** a session is renewed several times within the hour
- **THEN** every answer names the same end of the sign-in

#### Scenario: The sign-in has ended

- **WHEN** renewal is asked exactly one hour after the sign-in or later
- **THEN** the answer is 401 and no session cookie is set

#### Scenario: A deactivated person asks for renewal

- **GIVEN** a valid token of a person who was deactivated or removed
- **WHEN** renewal is asked
- **THEN** the answer is 401 and no session cookie is set

#### Scenario: The role changed since sign-in

- **GIVEN** a person signed in as viewer and was made a lead of another group
- **WHEN** the session is renewed
- **THEN** the new token carries the lead role and the new group
- **AND** it carries no viewer group list

#### Scenario: A token issued before this change

- **GIVEN** a valid token without a sign-in time and identifier
- **WHEN** renewal is asked with it twice
- **THEN** the first answer sets a token whose sign-in time is the issue time of the
  old one and which has an identifier
- **AND** the second answer is 401

#### Scenario: The times in a token contradict each other

- **WHEN** the sign-in time is later than the issue time, the issue time is in the
  future, or a time is not a positive whole number
- **THEN** the answer is 401 and no session cookie is set

### Requirement: Renewal accepts only the session cookie from the product's own pages

The renewal route MUST refuse with 403 a foreign Origin, a missing Origin unless the
browser marks the request as `same-origin`, and a request without the
`X-Session-Renew: 1` header. It MUST refuse with 401 a missing, expired or invalid
token, a PDF export token and an ended sign-in, and MUST NOT use a development
identity. When it cannot learn whether the sign-in has ended, it MUST answer 503. No
refusal may set a cookie, and no answer may be stored by a cache. Each renewal MUST be
written to the audit log with the person, the role and the address, without the token
or the email.

#### Scenario: A foreign page asks for renewal

- **WHEN** the Origin is not a configured frontend origin
- **THEN** the answer is 403 and no session cookie is set

#### Scenario: A proxy has removed the Origin

- **GIVEN** a request without an Origin
- **WHEN** it carries `Sec-Fetch-Site: same-origin` and the renewal header
- **THEN** the session is renewed

#### Scenario: A PDF token asks for renewal

- **WHEN** the cookie holds a valid PDF export token
- **THEN** the answer is 401 and no session cookie is set

#### Scenario: A tab under other access asks for renewal

- **GIVEN** a tab whose `X-Access-Mark` is not the present mark of the cookie's person
- **WHEN** it asks for renewal, or a request for renewal carries no mark
- **THEN** the answer is 412 and no session cookie is set
- **AND** the one renewal of a token issued before this change is not used up

#### Scenario: Redis is down during renewal

- **WHEN** the record of ended sign-ins cannot be read
- **THEN** the answer is 503 and the current session lives out its time

### Requirement: Renewal does not use up the sign-in limit

Renewal MUST be limited per person in a bucket of its own and MUST NOT count against
the per-address limit of the sign-in routes. A renewal request without a valid token
MUST be limited per address in that same separate bucket.

#### Scenario: An office behind one address

- **WHEN** many people behind one address renew their sessions in the same minute
- **THEN** nobody is refused, and a sign-in from that address still works

#### Scenario: One person asks too often

- **WHEN** one person asks for renewal more often than the limit in a minute
- **THEN** further requests get 429 and other people are not affected
