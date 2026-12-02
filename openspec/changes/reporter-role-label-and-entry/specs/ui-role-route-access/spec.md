## MODIFIED Requirements

### Requirement: Role denials render a uniform in-page wall

Every role gate (per-layout or per-page) MUST deny access by rendering the shared
in-page `ForbiddenPage` at the requested URL — never by redirecting the visitor
elsewhere. A role-prefixed route (`/reporter/*`, `/head/*`, `/admin/*`) MUST NOT be
reachable by a role outside its allowed set unless an explicit, documented
cross-role exception exists. The permanent redirect from a legacy `/lead/*` path
to the same `/reporter/*` path is a route move, not a denial, and runs before any
role gate.

#### Scenario: A denied role sees the in-page wall

- **WHEN** a role that fails a route's gate requests that route
- **THEN** the route renders `ForbiddenPage` at the same URL, with no redirect

#### Scenario: The lead preview route is lead-only

- **WHEN** a non-lead role (head, admin, or viewer) opens
  `/reporter/report/:id/preview`
- **THEN** the page renders the in-page `ForbiddenPage` wall (the preview is a
  lead self-review surface scoped to the viewer's own authorId, so it is
  meaningless for other roles)
- **AND** only the `lead` role renders the preview content
