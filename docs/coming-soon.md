# Coming soon

This is the canonical register of product work that is intentionally deferred
from the current WeeklyReport MVP. It contains only deduplicated, actionable
product intents. Completed, superseded, history-only, and process-only entries
are not retained here.

Nothing in this register is an implementation instruction. An item may move
to an OpenSpec change or implementation only after the owner gives a direct
instruction. Until then, its status is `deferred`.

## Current register

| ID                                 | Product intent                                                                                                | Surface         | Status     | Activation trigger                                                          |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------- | --------------- | ---------- | --------------------------------------------------------------------------- |
| `activate-telegram-bot`            | Enable Telegram delivery and interaction for weekly reports.                                                  | Integrations    | `deferred` | Direct owner instruction with channel and operational requirements.         |
| `add-holidays-calendar`            | Add a holiday calendar so planning and reporting can account for non-working days.                            | Planning        | `deferred` | Direct owner instruction with the source and ownership of holiday data.     |
| `add-jira-linkage`                 | Link report items to Jira work and preserve the intended traceability.                                        | Integrations    | `deferred` | Direct owner instruction with Jira scope and data contract.                 |
| `add-reporting-mode-selection`     | Let a publisher choose the reporting mode of a report before export; the supported modes are not yet defined. | Export          | `deferred` | Direct owner instruction naming the supported modes.                        |
| `add-slide-template-selection`     | Let a publisher choose the slide template used for an exported report.                                        | Export          | `deferred` | Direct owner instruction with the supported template set.                   |
| `merge-admin-head-roles`           | Consolidate administrative and head capabilities where the product model requires one role boundary.          | Authorization   | `deferred` | Direct owner instruction after the role policy is approved.                 |
| `support-multi-org`                | Support more than one organization with explicit tenant isolation.                                            | Tenancy         | `deferred` | Direct owner instruction with tenancy and migration boundaries.             |
| `refine-activity-escalation`       | Define deliberate activity escalation and deferral behavior.                                                  | Activities      | `deferred` | Direct owner instruction after the desired escalation policy is specified.  |
| `improve-version-restore-fidelity` | Improve version restore fidelity for the supported versioning model.                                          | Versioning      | `deferred` | Direct owner instruction with the restore contract and acceptance evidence. |
| `wire-agent-review`                | Connect the agent-review workflow to the supported product review path.                                       | Review workflow | `deferred` | Direct owner instruction naming the reviewer, evidence, and approval flow.  |

## Register rules

- The AI provider, prompt-management, assistant, and semantic-search work from
  PR #70 is current MVP functionality, not a deferred register item.
- Historical deferred trees, duplicate entries, research notes, and temporary
  review artifacts do not belong in this file or under `openspec/`.
- When an owner activates an item, first create or update the corresponding
  OpenSpec specification, then implement and verify it against the current
  main SHA. Re-evaluate this register after completion so it does not retain
  delivered functionality.
