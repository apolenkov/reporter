## ADDED Requirements

### Requirement: A sign-in failure after the assertion opens the error page

When the assertion is accepted and the session still cannot be created, the callback MUST redirect to the
sign-in error page with a fixed reason and MUST NOT send the internal error to the browser. A missing
reporting group and an email that belongs to another identity MUST share one reason, so the page does not
tell which emails are taken. The failure MUST stay audited and metered, and its cause MUST reach the error
tracking without the email. A failure of that reporting MUST NOT stop the redirect. An account that already
exists keeps its access: a missing group on its record does not refuse the sign-in.

#### Scenario: The email belongs to another identity

- **WHEN** a confirmed person's email is on record with a different SAML identity
- **THEN** the browser opens `/auth/error?reason=account_not_ready`
- **AND** no session cookie is set

#### Scenario: The database is unavailable

- **WHEN** session creation fails for any other reason
- **THEN** the browser opens `/auth/error?reason=sign_in_failed` and the cause is reported once

#### Scenario: The error tracking is down

- **WHEN** session creation fails and reporting the cause fails too
- **THEN** the browser still opens the sign-in error page

### Requirement: A sign-in that fails before the assertion is read opens the error page

A failure of `GET /auth/saml/login` to build the request for the identity provider, and a callback body that
cannot be read, for example one over the size limit, MUST redirect to `/auth/error?reason=sign_in_failed`.
The browser MUST NOT receive the server's default error page. The failure MUST be audited, metered and
reported as any other failed sign-in, and the size limit itself MUST stay the same.

#### Scenario: The identity provider request cannot be built

- **WHEN** a person opens the sign-in address and the SAML strategy fails
- **THEN** the browser opens `/auth/error?reason=sign_in_failed`

#### Scenario: The answer of the identity provider is too large

- **WHEN** the callback receives a body over the size limit
- **THEN** the browser opens `/auth/error?reason=sign_in_failed` and the strategy does not run

### Requirement: A sign-in refused by the rate limit opens the error page

The two sign-in addresses a browser opens itself, `GET /auth/saml/login` and `POST /auth/saml/callback`,
MUST answer a request over the sign-in limit with a redirect to the sign-in error page, whose reason says to
wait a minute. The limit, its counter, its log entry, its metric and the `Retry-After` header MUST stay the
same. Every other address under `/auth` MUST keep the `429` JSON answer, because a script reads it.

#### Scenario: A person opens sign-in too often

- **WHEN** a browser opens the sign-in address more often than the limit allows
- **THEN** it opens `/auth/error?reason=too_many_attempts` and shows no raw server answer

#### Scenario: A script is refused

- **WHEN** a sign-out request is over the same limit
- **THEN** the answer is `429` with the shared rate-limit error body
