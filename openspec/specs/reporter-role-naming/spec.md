# reporter-role-naming Specification

## Purpose

Names the report author role Reporter everywhere a user sees it while the stored role identifier stays `lead`, and serves Reporter pages under `/reporter` with a permanent redirect from `/lead`.

## Requirements

### Requirement: The report author role is named Reporter

Every user-visible role name for the `lead` role MUST read `Reporter`, taken from the shared role label map. The stored role identifier, database values, identity-provider mapping and API procedure names MUST stay `lead`.

#### Scenario: A report author signs in

- **WHEN** a user with the `lead` role opens the role picker or resumes a session
- **THEN** the interface names the role Reporter
- **AND** no visible text names that role Lead

#### Scenario: An admin filters users by role

- **WHEN** an admin opens the user list role filter
- **THEN** the option for the `lead` role reads Reporter and filters the same users as before

### Requirement: Reporter pages live under /reporter

Reporter pages MUST be served under `/reporter/...`. A request for any `/lead/...` path MUST receive a permanent redirect to the same path under `/reporter/...` with its query string. Role gates MUST apply to `/reporter/...` exactly as they applied to `/lead/...`.

#### Scenario: An old bookmark is opened

- **WHEN** a Reporter opens `/lead/report/<id>?tab=slides`
- **THEN** the browser lands on `/reporter/report/<id>?tab=slides` and the same report opens

#### Scenario: Another role opens a Reporter page

- **WHEN** a Head opens `/reporter/report/<id>/preview`
- **THEN** the in-page denial wall renders at that URL
