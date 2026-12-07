## 1. Requirements

- [x] 1.1 Specification delta for `repository-quality` and ADR 0030.

## 2. Test and workflow

- [x] 2.1 Add the export test and the `test:e2e-pdf` script; it passes with a running renderer and fails with the renderer stopped.
- [x] 2.2 Add the renderer service and the export step to `browser-e2e`.

## 3. Acceptance

- [ ] 3.1 CI is green on the final SHA, the export step ran, and the added time is recorded.
