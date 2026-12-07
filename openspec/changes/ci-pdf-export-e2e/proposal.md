## Why

Every report ends as a PDF, but no automated check renders one. The unit and integration tests use a fake renderer, so a change to the print page, the export worker or the renderer configuration can break the export while CI stays green.

## What Changes

- Add `e2e/pdf-export`: a head exports a published report through the API, the worker has Gotenberg print the web print page, and `pdftotext` must find a line of the report and its ID in the downloaded file.
- Add the `pnpm test:e2e-pdf` script.
- In CI, run it on one `browser-e2e` shard with `poppler-utils` and a Gotenberg service pinned to the image that local development already uses. A real renderer is the point of the check: a fake returns a valid file whatever the print page shows.

## Cost

One test of about 15 seconds on a development machine, plus the package install on one shard and the renderer image pull on four shards. The shards run in parallel with longer jobs; the target is at most three minutes added to a pull request.

## Out of scope

- Visual comparison of the PDF, mutation testing, deployment.

## Impact

`e2e/pdf-export`, `package.json`, `.github/workflows/ci.yml`, README, ADR 0030, the `repository-quality` specification.
