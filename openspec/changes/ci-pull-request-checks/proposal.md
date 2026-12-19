## Why

GitHub Actions starts only by hand, so a pull request shows no check at all. A broken format, file name, type or quick test reaches review unnoticed, and the repository gives contributors no automatic feedback. The full CI is too heavy to run on every pull request: it needs PostgreSQL, Redis, a browser and container builds.

## What Changes

- Add the workflow `pr-checks.yml`. It runs on pull requests and by hand and finishes in about two minutes. One job checks formatting, file naming, folder structure, Node.js consistency, repository cleanliness, OpenSpec and the quick tests; a second job type-checks every project.
- The workflow holds read-only repository permissions, installs from the lock file and pins every external action by full commit SHA.
- Add `.github/dependabot.yml` for weekly updates of workflow actions and npm packages, with the packages that must stay on their current line ignored.
- Describe the new workflow in README, CONTRIBUTING, AGENTS.md and `docs/`, and record the decision in ADR 0031.

## Out of scope

- Running coverage, browser acceptance, the supply-chain checks or the production build on pull requests; `ci.yml` keeps its manual start.
- Starting CodeQL or Scorecard on pull requests.
- Changing the full CI jobs.

## Impact

`.github/workflows/pr-checks.yml`; `.github/dependabot.yml`; README, `README.ru.md`, CONTRIBUTING, AGENTS.md, `docs/`; ADR 0031; the `repository-quality` specification.
