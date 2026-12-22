## Why

Two functions answer "what status does this product have". One takes the worst of the stored product status, the stage marks and the risks, and feeds the preview, report, history, dashboard and trends. The other lets only a risk raise an alarm, and feeds the lead overview, slides and form chips. One week therefore shows a product as blocked in the report and as at risk on a slide. The specifications disagree in the same way: `lead-report-controls-integrity` lets dashboards and slides read the stored product traffic light, while `status-risk-unification` forbids slides to read it.

## What Changes

- One function in `packages/shared` derives every status. Only a complete risk that covers a stage raises an alarm; a marked stage without a risk is on track; an unmarked stage has no status; a product has the worst of its stages.
- **BREAKING** The clause of `lead-report-controls-integrity` about the stored traffic light is withdrawn. `status-risk-unification` stands, because an alarm without a risk gives the reader nothing to act on and stays on screen after the risk is gone.
- A red or yellow mark without a risk becomes a visible note beside the status on every surface and a separate number in summaries. It changes no status and no count.
- The `at_risk` escalation type becomes `unbacked_mark`. The dashboard no longer lists it as an issue.
- Published weeks are not derived again. They keep the statuses frozen with the publication.

## Out of scope

- Rewriting stored marks or published snapshots.
- The selection of sections: submitted or with drafts, own or all authors. `label-status-scope` labels it.
- The group scope of any query.

## Impact

`packages/shared` status module, section and report schemas; `packages/report-persistence` mapper; `apps/api` section merge, cross-author, weekly report and history projections; `apps/web` lead overview, slides, report, print, history and dashboard with the `ru` and `en` dictionaries. No database migration.
