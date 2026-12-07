# deploy-caddy-config Specification

## Purpose

Define the production Caddy reverse-proxy contract for WeeklyReport.

## Requirements

### Requirement: Production API-owned paths route directly to the API

The `@api` matcher in the production Caddyfile (`deploy/helm/weeklyreport/files/Caddyfile`,
the single file loaded by the Helm chart) MUST route the API-owned
prefixes (`/api/web-vitals`, `/api/client-logs`, `/trpc`, `/auth`, `/health`,
`/admin/queues`, and `/pdfs`, including their nested paths) directly to
`api:3001`. The matcher MUST NOT claim frontend-owned Next.js routes. The
public `/metrics` path MUST remain unavailable at the edge. The forwarded
`X-Forwarded-For` MUST be the single resolved client address: the peer address
when no trusted proxy is configured, otherwise the address obtained by walking `X-Forwarded-For` from the right past the
configured trusted proxies (`trusted_proxies_strict`). `X-Real-IP` MUST carry the
same resolved address.

#### Scenario: An API request is proxied directly

- **WHEN** a request uses an API-owned prefix
- **THEN** Caddy reverse-proxies it directly to `api:3001`
- **AND** it does not fall through to the Web catch-all

#### Scenario: Public metrics remain unavailable

- **WHEN** a client requests `/metrics` or `/metrics/*`
- **THEN** Caddy returns `404`
- **AND** the request is not proxied to the API or Web service

#### Scenario: Forwarded client address

- **WHEN** a request reaches Caddy directly from a client with no trusted proxy configured
- **THEN** the api receives that client's address as its only `X-Forwarded-For` entry

#### Scenario: Forged forwarded address through a trusted peer

- **WHEN** a trusted proxy forwards a request whose `X-Forwarded-For` is `198.51.100.7, 203.0.113.9`
- **THEN** the api receives `203.0.113.9` as its only entry, not the left-most forged one

#### Scenario: Caddyfile has one location

- **WHEN** the chart's `.Files` source and production Caddy configuration are inspected
- **THEN** they use the canonical chart file and no second production copy exists

### Requirement: Production responses carry the security-header floor

The production `header` block MUST set the configured security headers,
including strict transport security, content-type sniffing protection, frame
protection, referrer policy, and the enforcing content-security policy. Required
environment variables for the site address and CSP reporting URI MUST be
explicitly supplied by the production environment.

#### Scenario: A production page response is inspected

- **WHEN** a client requests a page through the production Caddy site
- **THEN** the response includes the configured security-header floor
- **AND** the response does not expose the server identity header

### Requirement: The edge preserves the trusted forwarded protocol

The production Caddyfile SHALL NOT override `X-Forwarded-Proto` on proxied
requests. Caddy's forwarded-header handling SHALL supply it: the value sent by
a configured trusted proxy is preserved, otherwise it reflects whether the
client connection to Caddy used TLS.

#### Scenario: HTTPS terminated at the trusted Ingress

- **WHEN** the trusted Ingress forwards a public HTTPS request to the plain-HTTP edge with `X-Forwarded-Proto: https`
- **THEN** the api and web services receive `X-Forwarded-Proto: https`

#### Scenario: Untrusted client spoofs the protocol

- **WHEN** a peer outside the trusted proxies sends `X-Forwarded-Proto: https` over plain HTTP
- **THEN** the proxied request carries `X-Forwarded-Proto: http`
