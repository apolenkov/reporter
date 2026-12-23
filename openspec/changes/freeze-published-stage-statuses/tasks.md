## 1. Implementation

- [x] 1.1 The snapshot builder stores the stage statuses.
- [x] 1.2 One reader in `packages/shared` for published and live stages.

## 2. Tests

- [x] 2.1 A published status that today's rule does not give stays on the slide.
- [x] 2.2 A snapshot without the stored statuses opens and follows the rule.
- [x] 2.3 A lead without a shared product gets no foreign stage.

## 3. Acceptance

- [ ] 3.1 Root gates and `openspec validate freeze-published-stage-statuses --strict`.
