## Implementation

- [x] 1. Pin week headings; replace visible empty-cell marks with accessible empty cells.
- [x] 2. Compact unit headers and expose every row of an expanded unit.
- [x] 3. Show individual plan progress and a link to the first unanswered plan.
- [x] 4. Bring the linked blockers list into the overview; preserve validation and recovery.
- [x] 5. Keep the entry week in More details and restyle risk/decision capture.
- [x] 6. Isolate retained draft copying and its integration points in a dependent PR.
- [x] 7. Run regression, browser, repository and CI checks. Record the same demo product through Submitted before and after.
  - Pull request #3 head `21c87c6b0`: four contextual browser scenarios, six local gates and five GitHub checks passed. The same demo product and week reached Submitted from one database snapshot before (`820b69cb4`, 16.1 s) and after (`83a7e2f8`, 13.4 s). On `main` at `fc7553ac2` the six local gates and five GitHub checks passed again on 1 December; the browser run was not repeated.

## Owner-approved interface, 30 November

- [x] 8. Separate units and show edit affordances at rest at 1280 and 375 px.
- [x] 9. Show individual plan verdicts, contextual record capture and a linked bottom summary.
- [x] 10. Disclose blockers under Submit, pin mobile Submit and name promotions before confirmation.
- [x] 11. Unify labels, group view options and show the four reporting steps.
- [x] 12. Verify the approved interface, capture both widths, record the timed submission and review the diff.
  - Captures at 1280 and 375 px and the timed submission were taken on `83a7e2f8`, and independent Codex review of the diff ended with no open findings. A second review of `83a7e2f8..21c87c6b0` approved the changes before merge.
