# Source paths and selector notation

Part of [Lead form regression coverage](coverage.md).

## Source paths and selector notation

Paths below are relative to the repository root. To keep the tables readable:

| Prefix     | Exact source directory                         |
| ---------- | ---------------------------------------------- |
| `lead/`    | `apps/web/src/features/report-pages/ui/lead/`  |
| `pages/`   | `apps/web/src/features/report-pages/ui/`       |
| `section/` | `apps/web/src/features/report-sections/ui/`    |
| `model/`   | `apps/web/src/features/report-sections/model/` |
| `period/`  | `apps/web/src/features/period/ui/`             |
| `review/`  | `apps/web/src/features/review/ui/`             |
| `slides/`  | `apps/web/src/features/slides/ui/`             |
| `shared/`  | `apps/web/src/shared/ui/`                      |
| `spec/`    | `openspec/specs/`                              |

`button: Name` identifies the accessibility role and exact accessible name,
unless marked as a pattern. The node:test harness drives agent-browser CLI role
locators and freshly observed accessibility-tree refs. Scope repeated names to the named unit `article`,
week `group`, form or dialog. On Last week, scope each unanswered item to
`Unfinished items from last week` and check its checkbox and answer menu.
On This and next, products and activities share a list. Each `article` starts
with `Product` or `Activity` followed by its name. Use the observed group
prefixes `THIS WEEK`, `NEXT WEEK` and `Planned last week: ` to keep duplicate
texts in separate weeks. Report and Slides links are scoped to View mode because Main navigation also has a
Report link. `<item>` is a short test-owned description:
`apps/web/src/shared/lib/format/short-label.ts` flattens whitespace and truncates
action names to 60 characters with `…`. Native `<summary>` controls without an
explicit ARIA role appear as native `DisclosureTriangle` nodes in the observed
Chromium AX snapshot; that tree name is not an ARIA role. Table notation
`summary: Name` identifies the real disclosure and its accessible name. Some
summaries have no ref: assert the strict named scope count and use the CLI's
supported native `find role DisclosureTriangle ... --name ... --exact` command.
Use fresh snapshot refs for referenced controls; do not invent a button alias. Named
structural groups/forms/dialogs can have no ref; scope by their accessibility
subtree rather than requiring a ref on every container. On a phone, History
is a menu item in the record actions and opens a dialog. On a wide week page the history button for
a current entry opens a popover. Previous entries and the classic view use
a disclosure. Open the record to edit it on a phone. The
item dialog contains the move action. On wide screens the status button opens
the status menu.
Item, Risk, Decision and reopen editors use `dialog`; delete, discard, submit
and fill confirmations use `alertdialog`. Each unit has a named
`Risks and decisions for <name>` list. Scope its controls to the relevant
`listitem`. On Slides, use the named edit buttons and `data-record-id` rows.
The native decision date input has no implicit ARIA role. Its `Deadline` label identifies the native field; interactions use fresh `spinbutton` refs from the scoped dialog and stable `aria-valuemin`/`aria-valuemax` ranges, without inventing locale-specific segment names. The test presses digits or Backspace, blurs through the named Impact field and reads the label-associated ISO value to assert save/clear before Save and after reload. Read-only DOM assertions do not mutate the field. Await observable conditions and save acknowledgements, never timeout sleeps.

`saveDraft` and `saveChanges` await the live autosave status rather than clicking
a healthy Save button. Both allow a bounded render window for a local edit to
become Pending/Saving, then wait through the product's real autosave timer until
`Draft saved` (Overview) or `Autosaved` / `Saved HH:MM` (header) is observable with
no pending, saving, failed or unsaved-input status. Canonical editor saves may
already be acknowledged when the helper starts. Only an observed, enabled
`Retry save` or `Retry saving draft` error action is clicked; the helpers neither force healthy
saves nor retry a failed request repeatedly. Request-payload/count assertions
and reload persistence remain independent evidence of actual writes.
`waitDraftSaved` waits for the same settled status without activating Retry.

On desktop, `Next → Review` opens Step 3 from `This and next`. On Step 3 the
header shows `What to fix` for a blocked report or `Submit` for a ready one.
Only the shared action opens `Confirm submission`. The preview has no second button.
Editable drafts with prior open work open on Step 1 (`Review last week`); tests
that edit the form call `continueToWriteStep` explicitly after opening or reloading
to click `Continue to this and next week` and wait for `Status overview`.
Fill confirmation scrolls `lead-completion-scrollport` to
the top before clicking the Fill trigger;
window scroll does not move this internal content area.

Shared `waitScope`, `waitClosed` and `waitButton` use bounded observed AX
snapshot polling because the CLI has no role-wait command; no fixed sleeps are
used. For ordinary scopes, `waitScope` returns the matching snapshot. Dialogs
add a read-only wait for the actual role/name, no running surface animation and
a center hit target inside that dialog, then return a fresh observed snapshot.
`scopedRef` uses this existing readiness wait before reading its named target;
dialog assertions wait explicitly before direct snapshot reads. Shared waits
do not require `aria-modal`: the Report chat Sheet does not expose that
attribute. Section-editor `waitModal` preserves its own modal precondition
locally. Strict read-only opener-focus assertions live in
`e2e/lead-form/focus.ts`, shared without new lint exemptions or scripted focus
restoration. Auth/report-entry helpers live in `e2e/lead-form/access.ts` and
reuse the same 25-second `waitSnapshot`/`waitScope` policy: verify the native
dev-login role/email, observe the `getUrl` pathname and wait for the named report
surface. `waitNotification(text, session)` reuses the same 25-second snapshot
wait for exact StaticText inside `Notifications alt+T`. Pending Fill and reopen
use it; three pending Slides saves observe their success notification before
the retained modal-close checks. Navigation waits for `+ Risk`; concurrent
conflict recovery waits for its exact recovery-region text and error notification.
All persistence, request-count and dialog assertions remain. These ten
offline-return cases use AX waits; native text waits remain elsewhere.
These waits do not force or retry clicks. Expandable support sections await their real `aria-controls`
panel's platform animation completion before clicking moving controls. Full
tRPC `{ json, meta }` inputs are decoded with the existing `superjson` serializer
before canonical save-schema checks; no browser adapter is added.
