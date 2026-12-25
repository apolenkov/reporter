## Why

The full run before a merge shows a fast failure only after about eight minutes: the
slow ESLint shares one phase with the checks that measure seconds, so a structure or
an unused-export failure surfaces only once the long lint has run. The run log is
read from its beginning, so the reader needs ordered parts with visible names.

## What Changes

- The full set runs in ordered named parts: `quick` (the checks that measure
  seconds), then `lint` (typecheck, layering and ESLint), then `tests` (every test
  outside the web package), `tests-web`, then `build`. Each part prints its name and elapsed time, and a failed part stops
  the parts after it.
- `pnpm check:full --part <name>` runs one part alone; an unknown name fails
  with the list of the part names.
- No check is dropped or weakened, and every part stays within 15 minutes (the
  slowest, `lint`, measures about 8 minutes on the workstation).
- The push selection (`check:push`) stays exactly as it was: its plans carry no
  part names, run as one quiet part and print no part lines.

## Non-goals

- What the individual checks assert, and the integration and browser sets that
  surround the full run.

## Impact

- Code: `scripts/gates/push-checks/` (steps, runner, entrypoint) and its tests.
- Specs: one added requirement in `ci-merge-gate`.
- Docs: `docs/operations.md`, "Full run before a merge", gains the part flag.
