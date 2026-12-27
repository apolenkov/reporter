## 1. Step 1 — destination model and apply

- [x] Read stored destinations from the lead's open section by fixed priority (stored pause → `Pause`, explicit next plan → `Next week`, active Current → `This week`), count the automatic paused-work projection as none, and never offer or create a row for a `stableId` already present in the section in any week — active or resolved. Stored records appear once in the carried summary, with done Current rows rendered as read-only pills. No new stored decision field.
- [x] Keep prior-plan items awaiting a verdict as verdict rows with their canonical one-activation verdict controls (`Done`, `Won't do`, …) recorded immediately through the canonical verdict path, never through the apply.
- [x] Apply pending destination choices through the canonical draft save pipeline in one save: `This week` creates a carried Current occurrence (`carriedOver` set) and leaves a stored Current occurrence untouched; `Next week` creates/moves a Next occurrence clearing `carriedOver`; `Pause` writes the canonical paused tuple clearing `carriedOver`, with a required reason validated for length and invisible characters at the field; placing a paused item keeps `paused` status and its reason. Skip existing `stableId` values (including resolved), honor `PUBLISHED_RECORD_LOCKED`, `SECTION_ALREADY_SUBMITTED` and lifecycle guards, leave the predecessor unchanged, report partially failed rows with reasons while keeping their choices, and write nothing on a repeated or unchanged apply (no Undo for a no-op or a published-record removal).
- [x] Build the Step 1 screen: per-row `This week` / `Next week` / `Pause` segmented control (`aria-pressed`, shared `packages/ui` controls), read-only destination pills for stored records, the pre-apply tally, one explicit `Применить`/`Apply` control, the persistent visible retention warning as plain text next to the apply, and a fixed action row whose `Select all` plus per-row marks let the lead give all marked destination rows, including paused ones, one shared decision without offering Undo for Apply.
- [x] Keep pending choices across step navigation without writing; the step navigation never persists a destination change; the same `Tabs` tree keeps typed text, open editor and collapsed blocks across width/editability changes.

## 2. Step 2 — narrow-screen stacked weeks and labels

- [ ] On a narrow viewport the editable section shows `This week` and `Next week` stacked without week tabs; a submitted or other non-editable section keeps the week tabs.
- [ ] Short localized week tab labels `Last` / `This` / `Next` (`Прошлая` / `Эта` / `Следующая`), period dates without the year, content-height week tabs that stay inside the frame at 320 px.
- [x] Jumping to a record and opening its panel work in the stacked layout as well.

## 3. Step 3 — Clarify, risks/decisions text and the preview route

- [x] Unconfirmed carried records show a `Clarify` (`Уточнить`) button that returns to Step 2 with that record's editor open and focused; the marker clears only through a real canonical update.
- [x] Risks and Decisions are shown as text, not only as a count; item order and numbering follow the Head view (`priorityRank` then `stableId`).
- [x] `/reporter/report/:reportId/preview` leads to Step 3 for an editable report and to the overview for a submitted section; the separate section-preview screen is no longer rendered.
- [x] Step names mean the same in `ru` and `en`.

## 4. Tests

- [ ] Behavioral tests: destination reading priority (pause > next plan > Current, one pill per `stableId`), single-save apply, repeated/unchanged apply writes nothing, pause requires a reason, skipping is not a status change, quick `This week` for undecided rows, verdict rows keep one-activation answers, choices survive step navigation without writes, reload after apply opens Step 2, narrow stacked weeks vs submitted tabs, short labels/year-less dates, Clarify focus, `/preview` redirect.
- [x] Regression test for the possible saved-next-step move defect on the Overview.

## Verification

- [x] `cd apps/web && pnpm exec vitest run <touched folders>`
- [x] `pnpm exec eslint --max-warnings=0 <touched files>`
- [x] `pnpm exec tsc6 --noEmit -p apps/web/tsconfig.json`
- [x] `pnpm exec prettier --write <touched files>`
- [x] `npx openspec validate lead-weekly-v4-flow --strict`
- [x] `git diff --check`
