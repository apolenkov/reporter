## MODIFIED Requirements

### Requirement: SessionProvider never reports an unresolved session as anonymous

The `SessionProvider` session state MUST report loading while `auth.me` has not
resolved, including a pending query whose retry is paused because the browser
is offline or the tab is in the background. Only a resolved `null` session MAY
be exposed as unauthenticated. When `auth.me` fails after its retries are
exhausted and has never resolved, the provider MUST render the session error with
its retry action instead of children.

#### Scenario: Retry after a failed first auth.me is paused

- **WHEN** the first `auth.me` request fails and the browser goes offline before the retry
- **THEN** `useSession()` reports `isLoading: true` and `isAuthenticated: false` with no user
- **AND** no `useSession()` consumer receives a resolved anonymous session

#### Scenario: auth.me resolves with no session

- **WHEN** `auth.me` resolves with `null`
- **THEN** `useSession()` reports `isLoading: false` and `isAuthenticated: false`

#### Scenario: auth.me fails after its retries

- **WHEN** `auth.me` ends in a query error before it has ever resolved
- **THEN** the provider renders the session error with a retry action instead of children

## ADDED Requirements

### Requirement: A failed background session check keeps the page

When a session check fails after `auth.me` has resolved, the provider MUST keep
the children mounted with the last resolved session. The server MUST remain the
authority for every request.

#### Scenario: A later session check fails

- **GIVEN** `auth.me` has resolved and the page holds typed text
- **WHEN** a background `auth.me` check ends in a query error
- **THEN** the page stays mounted with the typed text
