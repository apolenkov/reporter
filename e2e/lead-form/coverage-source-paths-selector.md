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
week `group`, form or dialog. Chrome AX exposes the headings `Products` /
`Activities` and week prefixes `PREVIOUSLY PLANNED`, `CURRENT WEEK` and
`NEXT WEEK`; week groups include the date/period because ColumnHeading labels
both lines. Scope by those observed prefixes, not exact bare or title-case week
names. Forms/radios retain their actual title-case accessible labels. Report
and Slides links are scoped to View mode because Main navigation also has a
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
subtree rather than requiring a ref on every container. History is a disclosure,
not a menu with menuitem roles. Overview item edit and move actions are direct
row buttons; status actions live in the status button's menu.
Item, Risk, Decision and reopen editors use `dialog`; delete, discard, submit
and fill confirmations use `alertdialog`. Risk and Decision cards are plain
`div` elements, not `article` roles; choose their named action buttons or unique
Slides edit buttons and `data-record-id` rows instead of inventing semantic containers.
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

Completion actions are located by the single Header completion group
and its persistent `Submit` button (which advances to Step 3 on Steps 1–2 and opens
`Confirm submission` on Step 3 alongside `Confirm and submit`), not by a Save button.
Editable drafts with prior open work open on Step 1 (`Review last week`); tests
that edit the form call `continueToWriteStep` explicitly after opening or reloading
to click `Continue to Step 2: Write & plan` and wait for `Status overview`.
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
