# docs/

Curated documentation only: product guides, decisions and the agent rules.
Temporary review data and run artifacts do not belong in this directory.

| Path                         | What it is                                                                                                                  |
| ---------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `agent-rules.md`             | Full repository rules for agents and contributors: ownership map, database safety, invariants, delivery.                    |
| `artifacts.md`               | Source/local-state ownership, Git and Docker admission, CI evidence, image and report-export storage.                       |
| [`images/`](images/)         | Architecture, quality-gate and lifecycle diagrams (SVG, English and `.ru`), CLI captures for the [README](../README.md).    |
| [`adr/`](adr/README.md)      | Architecture and product decisions, including [GitHub checks](adr/0026-github-actions-checks-coverage-and-supply-chain.md). |
| `exemplary-code-standard.md` | Current code-quality and maintainability standard.                                                                          |
| `how-it-was-built.md`        | How the project is built: agent participation and decisions ([ru](how-it-was-built.ru.md)).                                 |
| `onboarding.md`              | New-contributor guide: setup, development, testing, workflows.                                                              |
| `quick-start.md`             | Local setup steps, dev login, main commands and delivery gates.                                                             |
| `environment.md`             | Environment precedence and safe contracts for dev, tests, local dependencies, production Helm, and CI.                      |
| `gitlab-ci.md`               | Optional GitLab deployment and local image build.                                                                           |
| `kubernetes.md`              | Kubernetes delivery: Helm chart install, upgrade, secrets, rollback limits, backup, recovery.                               |
| `operations.md`              | Production runbook: first deploy, health triage, backups and restore, secret rotation, rollback.                            |
| `sdlc.md`                    | Lifecycle control map and fail-closed prerequisites for the first production point.                                         |
| `llm-report/`                | Current Report Assistant flow, component boundaries, and load-bearing invariants.                                           |
| `coming-soon.md`             | Canonical register of intentionally deferred product work awaiting direct owner instruction.                                |

A clickable [mockup of the weekly form](design/weekly-report/index.html) uses synthetic data and Russian text;
it is not product code.

Product tests are colocated with the code they verify. The disposable-database
boundary remains documented in `AGENTS.md` and `docs/onboarding.md`.
