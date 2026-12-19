## 1. Requirements

- [x] 1.1 Specification delta for `repository-quality` and ADR 0031.

## 2. Workflow

- [x] 2.1 Add `pr-checks.yml` with the `static` and `typecheck` jobs.
- [x] 2.2 Add `dependabot.yml` for workflow actions and npm packages.

## 3. Descriptions

- [x] 3.1 README, `README.ru.md`, CONTRIBUTING, AGENTS.md and `docs/` name the new workflow and the unchanged manual CI.

## 4. Acceptance

- [ ] 4.1 Root gates, `openspec validate ci-pull-request-checks --strict`, and a pull request run of `pr-checks.yml` on the final SHA.
