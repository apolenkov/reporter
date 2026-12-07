# CI renders a PDF with the real renderer

**Status:** accepted
**Date:** 2026-12-07
**Superseded-by:** None

## Context

ADR 0027 left PDF export against a real Gotenberg outside CI. The unit and
integration tests use a fake renderer, so nothing automated notices when the
print page, the export worker or a renderer release stops producing the
report.

## Decision

One `browser-e2e` shard runs `pnpm test:e2e-pdf` against a Gotenberg service
pinned to the digest that local development uses. The test exports a published
report through the API and reads the text of the downloaded file. This replaces
the PDF export sentence of ADR 0027; the rest of that record stands, and
mutation testing stays outside CI.

## Alternatives

- A separate CI job: it repeats the install, the database seed and the
  application start that the browser shards already do.
- A fake renderer in CI: it returns a valid file whatever the page shows.

## Consequences

Every shard pulls the renderer image because service containers cannot be
limited to one matrix entry. The web app listens on all interfaces of the runner
so that the renderer container can reach it. The CI service carries its own
renderer settings, so the test does not cover the settings of local development
or of the chart; only the image is checked to be the same.
