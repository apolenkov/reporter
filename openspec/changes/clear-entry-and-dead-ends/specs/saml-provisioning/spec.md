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
