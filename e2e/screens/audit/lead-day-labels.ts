// The Russian names the lead-day run drives, every one read from the shipped
// dictionaries so a reworded control keeps its step. Only placeholders are
// filled here; the roles and labels are the selectors, never a place in the
// grid, so the run walks the old field-at-the-bottom and the new
// field-at-the-top cards alike. Names the shared journey already builds
// (entry lines, edit triggers, save status) are imported from it instead.
import common from "../../../apps/web/src/i18n/messages/ru/common.json" with { type: "json" };
import guided from "../../../apps/web/src/i18n/messages/ru/guided.json" with { type: "json" };
import errors from "../../../apps/web/src/i18n/messages/ru/lead-errors-overview.json" with { type: "json" };
import header from "../../../apps/web/src/i18n/messages/ru/lead-header.json" with { type: "json" };
import overview from "../../../apps/web/src/i18n/messages/ru/lead-overview.json" with { type: "json" };
import editor from "../../../apps/web/src/i18n/messages/ru/lead-overview-editor.json" with { type: "json" };
import slides from "../../../apps/web/src/i18n/messages/ru/site-slides.json" with { type: "json" };

/** A dictionary template with only its named placeholders filled. */
function filled(template: string, values: Readonly<Record<string, string>>): string {
  return Object.entries(values).reduce(
    (text, [key, value]) => text.replaceAll(`{${key}}`, () => value),
    template,
  );
}

export type EntryWeek = "current" | "next";

const weekLabel: Readonly<Record<EntryWeek, string>> = {
  current: editor.en.wc,
  next: editor.en.wn,
};

export const DAY = {
  editMinimal: filled(overview.mt.edt, { text: "Minimal editable report item" }),
  delete: common.actions.delete,
  deleteTitle: editor.rec.de,
  entryDeleted: errors.overview.entryDeleted,
  submitted: header.status.submitted,
  tabsLabel: guided.stepper.navLabel,
  stepCarry: guided.stepper.step1.title,
  stepWrite: guided.stepper.step2.title,
  stepCheck: guided.stepper.step3.title,
  carryRegion: guided.carry.sectionLabel,
  carryList: guided.carry.listLabel,
  carrySelectAll: guided.carry.selectAll,
  carryDecisions: `${guided.carry.decisionForMarked}: ${guided.carry.chooseMarked}`,
  carryToThisWeek: guided.carry.destinationThisWeek,
  apply: guided.carry.apply,
  previewRegion: guided.preview.sectionLabel,
  doneQuestion: overview.wp.done,
  planQuestion: overview.wp.plan,
  addRisk: editor.sv.ar,
  addDecision: editor.sv.ad,
  riskField: overview.sh.r,
  impactField: overview.sh.i,
  mitigationField: overview.sh.m,
  decisionField: overview.sh.dc,
  addDetails: /^\+ Добавить влияние/u,
  saveRecord: common.actions.save,
  collapse: (name: string) => filled(overview.ln.co, { name }),
  expand: (name: string) => filled(overview.ln.ex, { name }),
  collapseAll: header.toolbar.collapseAll,
  expandAll: header.toolbar.expandAll,
  deck: slides.carousel.deckAria,
} as const;

/** The quick-entry line of one unit and week: the field the run types into. */
export function entryLine(unit: string, week: EntryWeek): string {
  return filled(week === "current" ? editor.en.lc : editor.en.lp, {
    name: unit,
    week: common.weeks[week],
  });
}

/** The quick-entry form the focused line opens. */
export function entryForm(unit: string, week: EntryWeek): string {
  return filled(editor.en.aa, { name: unit, week: weekLabel[week] });
}

/** The unit's card: an article named "{kind} {name}". */
export function unitCard(unit: string, kind: "product" | "activity"): string {
  return filled(overview.ln.ua, {
    kind: kind === "product" ? overview.sh.p : overview.sh.a,
    name: unit,
  });
}

/** The risk and decision forms carry their unit's name. */
export const riskForm = (unit: string): string => filled(overview.rf.ar, { name: unit });
export const decisionForm = (unit: string): string => filled(overview.rf.ad2, { name: unit });
