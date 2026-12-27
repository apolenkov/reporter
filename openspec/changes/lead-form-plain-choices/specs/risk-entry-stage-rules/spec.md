## MODIFIED Requirements

### Requirement: Covering risks force a severity floor on stage chips

A stage chip, AS DISPLAYED, MUST render at least the highest covering risk's severity when its stage is covered by at least one non-empty own risk (precedence: blocked > at-risk), and MUST NOT show on-track or empty while covering risks exist. The floor applies at RENDER time in the live lead form (`applyRiskSeverityFloor` in `lead-form-sync-bridge.tsx`) and on every report surface, always through the shared `deriveStageStatus`. It MUST also COLLAPSE a stale unbacked severity: a raw at-risk/blocked stage with NO covering risk MUST render without a status on the live form and on every other surface, with the unbacked mark disclosed to readers beside the product status; `applyRiskSeverityFloor` MUST route every own stage through `deriveStageStatus` (not only stages with a covering risk), so the live form and read model never disagree on an orphan explicit severity. The RAW read-model status is a separate layer: `mapLeadProducts` in `apps/web/src/features/report-sections/model/lead-form-2/lead-form.ts` floors a NON-EMPTY stage (up to a worse risk, collapsing a stale unbacked severity) through `deriveStageStatus` but PRESERVES an EMPTY stage's raw status (the empty→empty guard) and records coverage via `coveredByOwnRisk` for the completeness counter.

For this floor and coverage annotation, a covering risk MUST be complete. Incomplete risks remain visible as incomplete to their authorized author but MUST NOT floor either the author-private form or reviewer-facing projections; scoped omission disclosure is separate from status and does not imply that no risk exists.

#### Scenario: saving a risk raises the covered chip

- **WHEN** the lead saves a non-empty risk with severity blocked covering the
  Development stage whose chip shows on-track
- **THEN** the Development chip renders blocked without any extra confirmation

#### Scenario: an orphan explicit severity collapses on the live form

- **WHEN** a draft loads with a persisted explicit blocked stage status and no covering risk
- **THEN** the chip renders without a status on the live form, matching the read model, with no interaction to correct it

#### Scenario: the read-model mapper preserves raw status and annotates coverage

- **WHEN** the read-model mapper builds a product whose stage has an empty status but a non-empty covering own risk
- **THEN** the mapper keeps the stage's raw status empty and sets `coveredByOwnRisk` to true (not floored)
- **AND** the live form and slides/head-review re-floor the chip to the risk severity at render

#### Scenario: incomplete blocked risk cannot floor a stage

- **WHEN** an incomplete blocked risk covers a stage and no complete risk covers it
- **THEN** neither author-private nor reviewer-facing stage status is floored by that draft
- **AND** the author sees the draft marked incomplete and scoped reviewers see an omission indication without draft text
