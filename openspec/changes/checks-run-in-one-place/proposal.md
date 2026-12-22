## Why

Most pushes ran the full set on the workstation and `ci.yml` ran the same checks again.

## What Changes

- `check:push`: static checks, a secret scan of the new commits, tests of what the change reaches.
- `check:full` (now with the build) runs once per wave on the workstation before the merge.
- `ci.yml` keeps coverage with integration tests, the browser suite and the release images.
- `pr-checks.yml` is deleted with its requirement.

## Out of scope

Running integration tests on the workstation without Docker.

## Impact

`scripts/gates/push-checks`, `.github/workflows/ci.yml`, ADR 0032, the check descriptions in `docs/`.
