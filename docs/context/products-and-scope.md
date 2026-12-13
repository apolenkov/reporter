# WeeklyReport glossary: products, stages, items and scope

Part of [CONTEXT.md](../../CONTEXT.md).

## Products, stages, items & scope

**Product**:
The unit a report is organized around (the `Project` row). Belongs to exactly
one reporting group (`GroupProduct`, one-group-per-product). Multiple leads can
contribute to one product within a period.
_Avoid_: project (the DB model name; in product language it is a "product").

**SDLC stage**:
One of the fixed lifecycle phases (`Planning`, `Analysis`, `Design`,
`Development`, `Testing`, `DevOps`, `Support`). A product-parented record carries
at least one stage selected from the product's assigned stages; activity-parented
records carry none. An item normally names one stage, while risks and decisions
may legitimately span several stages.
_Avoid_: phase, step.

**Stage chip**:
The small pill on an item row naming its stage (and the contributing lead's
initials, e.g. "Development · ВИ"). It is an IDENTITY label only — uniform
treatment, NOT a status hue. Workflow status is conveyed separately (the row
stripe / a dedicated signal), never by the chip's fill.
_Avoid_: status badge (the chip is identity, not status).

**Stage assignment / unassigned stage**:
A stage belongs to a product for reporting only when a person is assigned to it
on that product (the stage×product slot is occupied). An **unassigned stage** is
a stage×product slot with no assignment — nobody is accountable for reporting it.
An unassigned stage is OUT of that product's reporting (not shown, not counted,
not awaited), as if the stage does not exist for the product. Exclusion is purely
assignment-driven — there is NO traceability carve-out: a risk or persisted
status NEVER keeps an unassigned stage visible. Health stays traceable anyway
because product health folds covering risks only through OWNED stages (a risk on
an unassigned stage never drove the traffic light), and the covering risk stays
listed in the risk section, so any severity is explained by a visible object
without the stage chip. Distinct from a **foreign-owned stage**, which IS assigned
(to another lead) and remains part of the pipeline.
_Avoid_: vacant chip / grey stage (an unassigned stage is excluded, not rendered
greyed).

**Позиция / Record (запись)**:
The umbrella for the four kinds of report line a lead authors in a section — a
current-week item, a next-week item, a risk, and a decision. Russian: _позиция_;
in code and on screen the term stays **record** (English _position_ is already
taken — see _Position (должность)_). A позиция is the unit a reviewer acts on
(per-record _Review comment_ + section _Verdict_, see ADR 0009 and the
`review-verdict-integrity` spec) and the unit quick-entry creates and moves (see
the `activity-reporting-unit` spec).
A позиция that has appeared in a PUBLISHED report can never be deleted — only
RESOLVED (marked done) or carried forward; one that has only ever been a
never-published draft CAN be deleted (an uncommitted mistake — typo, duplicate,
wrong product). It moves between states kanban-style — _done_ closes it; the other Progress
states (see _Progress (item status)_) keep it open — and open work is not lost at the period boundary (the
carry-over scope contains items and decisions). A delete-locked позиция shows a
marker saying why. See ADR 0015.
_Avoid_: English "position" (that is the HR job title); deleting a published позиция
to make it go away (resolve or carry it forward instead).

**Tracked work**:
A piece of work whose identity continues across reporting periods until it is
completed or explicitly abandoned. Its weekly wording, stage and next step may
change without turning it into unrelated work.
_Avoid_: clone (continuing existing work is not creating a separate task).

**Weekly update**:
An author's account of what happened to tracked work during one reporting
period. A later plan does not replace that account, and a published account
remains part of the historical record.
_Avoid_: task status used without a period when describing historical progress.

**Next-period commitment**:
An explicit intention to work on tracked work in the next reporting period,
distinct from the result reported for the current period. Repeating the same
commitment continues the work; creating a genuinely separate task does not.
_Avoid_: duplicate; treating an intention as evidence that work has started.

**Open-work register**:
Outstanding tracked work, including paused and deferred work, that remains
discoverable even when absent from the next period's committed plan.
_Avoid_: next-week plan (not every unfinished task is a commitment for next week).

**Item resolution**:
An explicit final decision about tracked work: completion reports delivery,
while Won't do records that the work will not be performed and why.
_Avoid_: deletion, postponement, or another progress status for Won't do.

**Restore plan**:
A correction of a Won't do decision while the author's section is editable,
returning the work to its previous state without erasing the decision's history.
_Avoid_: reopening a published report; later resumption is a new weekly occurrence.

**Progress (item status)**:
The stored `workflowStatus` of an item — what the lead SAYS about the work:
`planned | in_progress | paused | postponed | done`. Each item type owns a
subset: current-week → planned (not started) / in progress / paused / done; next-week → planned /
postponed. **Paused** = on hold, the lead intends to resume. **Postponed** =
consciously pushed beyond this period; postponed work is NOT auto-carried —
re-planning it is an explicit call. Neither paused nor postponed raises any
alarm. A commitment entering its reporting period stays planned until its
author confirms progress. (Model locked in the `item-progress-lifecycle` spec.)
_Avoid_: blocked as an item status (that is an Alarm, see below); "completed"
as a separate flag (done-ness lives in the status); stage (a stage is the SDLC
phase, not the progress state); "workflow status" as a separate term (this IS
the stored `workflowStatus`).

**Alarm (derived severity)**:
The at-risk/blocked severity an item DISPLAYS, always derived from its covering
risks — never stored on the item. Creating a blocker (a blocked-severity risk)
is the only way an item reads blocked; resolving the risk releases the item.
_Avoid_: "blocked item status", "setting an item to at-risk" (you create or
resolve a risk instead).

**Decision**:
A choice a lead needs leadership to make, phrased as a yes/no or short
statement and recorded against ONE product. Like an item or a risk, a decision
is product-scoped: its SDLC stage options are the stages owned on the selected
product, and changing the product re-scopes them. All three record dialogs
share this product↔stage rule. A decision's **owner** is
its author — the lead who raised it; ownership is implicit (set to the author on
create, preserved on edit) and is NOT separately assignable, so the dialog shows
no Owner field.
_Avoid_: discussion topic (a decision is a specific call, not an open question).

**Escalation / Needs Attention**:
A distinct head-facing call-out for a product (an `Escalation` row surfaced as the
"Needs Attention" banner). It MUST add information, never a verbatim copy of an
item already shown in the card.
_Avoid_: blocker (a blocker is an item/risk severity; the call-out is a summary).

**Scope** (the head report grouping axis):
`by product` — the full cross-lead portfolio aggregate of a product. `by lead` —
each product card sliced to ONE lead's own contribution (their items / risks /
decisions / stages), so a lead with two products shows two cards under them and no
other author's content mixes in.
_Avoid_: view (view = edit/slides mode; scope = the grouping axis).

**Report overview** (the summary band atop the report):
The at-a-glance grid above the report body. It is SCOPE-ADAPTIVE: in `by product`
scope it summarizes products (one card per product); in `by lead` scope it
summarizes leads (one card per lead that has content, carrying the lead's name,
their worst product status, and their summed record counts), and a card jumps to
that lead's group. The overview's grouping unit ALWAYS matches the report body's
grouping unit so the summary and the body agree.
_Avoid_: "Portfolio Overview" as a fixed product-only label (the overview's unit
follows scope; the heading adapts).

**Own contribution**:
The records a lead authored in a period — their items, risks, decisions, and the
stages they own. In the default **Mine only** record visibility, the lead's own
report page shows only this for record content.
_Avoid_: my section (a section is the DB row; own contribution is the content a
lead is accountable for).

**Product context** (on a lead page):
The honest overall health of a co-owned product, derived from ALL contributing
leads' stages. In **Mine only** visibility it appears as status colour only (the
product health hue stays honest while foreign stage chips are hidden); in
**Everyone** visibility the co-owned product's foreign stage chips and records
become visible. It exists so a lead is not blind to a product they co-own going
red on a stage they do not own.
_Avoid_: by product (that is the head grouping axis, not a lead-page mode).

**Record visibility** (lead report page):
The lead-page toggle between two states. **Mine only** (default) shows only the
lead's own contribution and own stage chips; foreign records are not fetched and
foreign chips are hidden, while product health colour stays honest. **Everyone**
fetches and shows, read-only, the full records of co-owners on products the lead
co-owns — item / risk / decision text, the owning author's name, and the foreign
stage chips — bounded by the same access rule that governs Product context.
_Avoid_: scope (scope = the head's by-product / by-lead grouping axis; record
visibility is a lead-page own-vs-everyone toggle).

**Document action** (report toolbar vocabulary):
A toolbar control that operates on the report document itself — it creates,
persists, commits, or exports report content (Save, Submit, Publish &
Lock, Fill-From, PDF export). Distinguished from a Context control by what it
acts on, not by whether it writes. The lead's commit control is labeled
**Submit** (not "Submit Section"): on the lead page a lead only ever sees their
own section, so "Section" added no information — it is the per-lead _Lead
submission_ act, kept visually distinct from the head's whole-report "Publish &
Lock".
_Avoid_: action (period nav is also "an action"); write action (PDF/version do
not write yet are document actions).

**Context control** (report toolbar vocabulary):
A toolbar control that changes which report is shown or how it is presented,
without operating on the document — period navigation, archive filter, scope,
view mode, expand-all. A context control may persist a setting;
persistence does not make it a document action.
_Avoid_: filter (only some are filters); view control (view = the narrow
edit/slides mode; Context control is the broader umbrella).
