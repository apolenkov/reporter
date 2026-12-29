# docs/

Curated documentation only: product guides, decisions and the agent rules.
Temporary review data and run artifacts do not belong in this directory.

| Path                                                             | What it is                                                                                                                  |
| ---------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| [`README.md`](README.md)                                         | This documentation index.                                                                                                   |
| [`agent-rules.md`](agent-rules.md)                               | Full repository rules for agents and contributors: ownership map, database safety, invariants, delivery.                    |
| [`artifacts.md`](artifacts.md)                                   | Source/local-state ownership, Git and Docker admission, CI evidence, image and report-export storage.                       |
| [`context/`](context/)                                           | Product context and reporting vocabulary.                                                                                   |
| [`context/products-and-scope.md`](context/products-and-scope.md) | Product glossary: products, stages, items and reporting scope.                                                              |
| [`design/`](design/)                                             | Design-system references.                                                                                                   |
| [`design/color.md`](design/color.md)                             | Design-system color tokens and light/dark palette rules.                                                                    |
| [`feedback-demo.md`](feedback-demo.md)                           | Start a local demo and collect product feedback.                                                                            |
| [`images/`](images/)                                             | Architecture, quality-gate and lifecycle diagrams (SVG, English and `.ru`), CLI captures for the [README](../README.md).    |
| [`adr/`](adr/README.md)                                          | Architecture and product decisions, including [GitHub checks](adr/0026-github-actions-checks-coverage-and-supply-chain.md). |
| [`exemplary-code-standard.md`](exemplary-code-standard.md)       | Current code-quality and maintainability standard.                                                                          |
| [`how-it-was-built.md`](how-it-was-built.md)                     | How the project is built: agent participation and decisions.                                                                |
| [`how-it-was-built.ru.md`](how-it-was-built.ru.md)               | Russian translation of the project history.                                                                                 |
| [`onboarding.md`](onboarding.md)                                 | New-contributor guide: setup, development, testing, workflows.                                                              |
| [`onboarding-database.md`](onboarding-database.md)               | Guarded local database setup, sample data and migrations.                                                                   |
| [`onboarding-environment.md`](onboarding-environment.md)         | Local configuration, environment variables and dependencies.                                                                |
| [`onboarding-openspec.md`](onboarding-openspec.md)               | Contract-first OpenSpec workflow and validation.                                                                            |
| [`quick-start.md`](quick-start.md)                               | Local setup steps, dev login, main commands and delivery gates.                                                             |
| [`environment.md`](environment.md)                               | Environment precedence and safe contracts for dev, tests, local dependencies, production Helm, and CI.                      |
| [`gitlab-ci.md`](gitlab-ci.md)                                   | Optional GitLab deployment and local image build.                                                                           |
| [`kubernetes.md`](kubernetes.md)                                 | Kubernetes delivery: Helm chart install, upgrade, secrets, rollback limits, backup, recovery.                               |
| [`kubernetes-local-stand.md`](kubernetes-local-stand.md)         | Local Kubernetes stand and the transition to production.                                                                    |
| [`operations.md`](operations.md)                                 | Production runbook: first deploy, health triage, backups and restore, secret rotation, rollback.                            |
| [`operations-backups.md`](operations-backups.md)                 | Scheduled backups, retention, restore drills and recovery.                                                                  |
| [`operations-migrations.md`](operations-migrations.md)           | Forward-only migrations and failed-migration recovery.                                                                      |
| [`sdlc.md`](sdlc.md)                                             | Lifecycle control map and fail-closed prerequisites for the first production point.                                         |
| [`llm-report/`](llm-report/)                                     | Report Assistant documentation and diagram sources.                                                                         |
| [`llm-report/README.md`](llm-report/README.md)                   | Report Assistant flow, component boundaries and load-bearing invariants.                                                    |
| [`llm-report/architecture.mmd`](llm-report/architecture.mmd)     | Mermaid source of the Report Assistant component architecture.                                                              |
| [`llm-report/logical-flow.mmd`](llm-report/logical-flow.mmd)     | Mermaid source of the Report Assistant request and response flow.                                                           |
| [`coming-soon.md`](coming-soon.md)                               | Canonical register of intentionally deferred product work awaiting direct owner instruction.                                |

Product tests are colocated with the code they verify. The disposable-database
boundary remains documented in `AGENTS.md` and `docs/onboarding.md`.
