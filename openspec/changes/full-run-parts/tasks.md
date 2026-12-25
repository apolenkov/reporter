## 1. Parts

- [x] 1.1 Give every full step a part in `scripts/gates/push-checks/steps.ts`:
      `quick`, `lint`, `tests`, `tests-web`, `build`, and add `stepsOfPart`.
- [x] 1.2 Group steps into parts in `scripts/gates/push-checks/runner.ts`: run the
      parts in order, print the name and the time of each part, stop after a failed part.
- [x] 1.3 Accept `--part <name>` in `scripts/gates/push-checks/check-push.ts`: an
      unknown name fails with the list of the part names; a part selects from the full set only.
- [x] 1.4 Tests: the part composition of the full set, no check lost between the
      parts, the quiet one-part push plan, a failed part stops the later parts.

## 2. Verification

- [x] 2.1 `pnpm test:push-checks`, `pnpm test:operations`, `pnpm spec:check`, and
      the type, lint and format checks of the changed files.
- [ ] 2.2 On the assembled tree: one full run showing each part within 15 minutes.
