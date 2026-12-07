## 1. Requirements

- [x] 1.1 Specification delta for `repository-quality` and ADR 0030.

## 2. Test and workflow

- [x] 2.1 Add the export test and the `test:e2e-pdf` script; it passes with a running renderer and fails with the renderer stopped.
- [x] 2.2 Add the renderer service and the export step to `browser-e2e`.

## 3. Acceptance

- [x] 3.1 The export step ran in CI and passed (1 test, 0 skipped), and the added time
      is recorded: step 14 s, container start 21–30 s against 16–18 s before.
