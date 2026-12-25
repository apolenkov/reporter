## MODIFIED Requirements

### Requirement: The Head Dashboard Sheds Non-Signal Chrome While Keeping KPIs

The head dashboard SHALL render `KpiCards` with the three current signals
(Reporter submissions / Deadline / Risks & Blockers) before the `LeadSummaryTable`, and
keep the action queue within its container with no page-level horizontal scroll
at every width.

The `LeadSummaryTable` MUST stack as per-lead cards below the `lg` (1024px) breakpoint and MUST
engage its aligned six-track action queue only at and above `lg`, where the
identity, badges, freshness, content summary, primary action, and toggle tracks
MUST fit the desktop container. Below `lg`, the stacked layout MUST prevent
page-level overflow. `BlockedAtRiskTable`
state correctness MUST be verified against the escalation/`at_risk` flagged-red roll-up, not
redesigned.

#### Scenario: The current KPI cards precede the queue

- **GIVEN** the head dashboard
- **WHEN** it renders
- **THEN** `KpiCards` shows Reporter submissions, Deadline, and Risks & Blockers
- **AND** the Period Summary queue follows those signals

#### Scenario: The lead summary stacks without horizontal scroll in the tablet band

- **GIVEN** the head dashboard `LeadSummaryTable` at a tablet width (768–1023px)
- **WHEN** it renders
- **THEN** each lead renders as a stacked card whose counts wrap as a labeled-value list
- **AND** neither the card nor the page shows a horizontal scrollbar

#### Scenario: The lead summary aligns as a grid at desktop width without horizontal scroll

- **GIVEN** the head dashboard `LeadSummaryTable` at desktop width (≥1024px)
- **WHEN** it renders
- **THEN** the per-lead counts align on shared subgrid column rails
- **AND** the table fits inside its card with no horizontal scrollbar
