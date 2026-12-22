## Why

Every reader downloads both interface languages, and nothing stops the page from growing.

## What Changes

- Each dictionary is a chunk of its own, loaded for the reader's language; switching loads the other one.
- `next build` output is checked against a page weight budget, and the build fails over it.

## Out of scope

Lazy loading of editors, LCP/CLS/INP measurement, splitting a dictionary by section.

## Impact

`apps/web/src/i18n`, `apps/web/scripts/check-page-weight.ts`, the web `build` script.
