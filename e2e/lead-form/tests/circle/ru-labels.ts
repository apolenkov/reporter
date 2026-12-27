import common from "../../../../apps/web/src/i18n/messages/ru/common.json" with { type: "json" };
import guided from "../../../../apps/web/src/i18n/messages/ru/guided.json" with { type: "json" };
import headDashboard from "../../../../apps/web/src/i18n/messages/ru/head-dashboard.json" with { type: "json" };
import headReports from "../../../../apps/web/src/i18n/messages/ru/head-reports.json" with { type: "json" };
import header from "../../../../apps/web/src/i18n/messages/ru/lead-header.json" with { type: "json" };
import headerWeek from "../../../../apps/web/src/i18n/messages/ru/lead-header-week.json" with { type: "json" };
import overview from "../../../../apps/web/src/i18n/messages/ru/lead-overview.json" with { type: "json" };
import editor from "../../../../apps/web/src/i18n/messages/ru/lead-overview-editor.json" with { type: "json" };
import periodDraft from "../../../../apps/web/src/i18n/messages/ru/lead-period-draft.json" with { type: "json" };
import review from "../../../../apps/web/src/i18n/messages/ru/lead-records-review.json" with { type: "json" };
import periodActions from "../../../../apps/web/src/i18n/messages/ru/period-actions.json" with { type: "json" };

// The labels come from the Russian dictionaries, so a reworded control keeps
// its journey. Only the placeholders are filled here.
function filled(template: string, values: Readonly<Record<string, string>>): string {
  return Object.entries(values).reduce(
    (text, [key, value]) => text.replaceAll(`{${key}}`, () => value),
    template,
  );
}

/** The title of the lead's week page; the dates in it change every week. */
export const WEEK_HEADING = {
  role: "heading",
  name: new RegExp(`^${filled(headerWeek.week.title, { range: ".+" })}$`, "u"),
} as const;

export const RU = {
  roles: common.roles,
  save: common.actions.save,
  inProgress: common.progress.inProgress,
  overview: overview.ov.t,
  toWrite: guided.carry.continue,
  toPreview: header.header.submit,
  preview: guided.preview.sectionLabel,
  confirmAndSubmit: guided.preview.confirmAndSubmit,
  confirmTitle: header.confirmDialog.title,
  confirmButtons: [header.confirmDialog.confirm, header.confirmDialog.confirmPromote],
  submittedToast: header.toasts.reportSubmitted,
  requestReopen: header.header.requestReopen,
  unsetStatus: overview.ctl.ns,
  textEditor: overview.mt.eit,
  feedback: review.review.leadFeedback.sectionLabel,
  reason: review.review.requestChanges.reasonLabel,
  sendBack: review.review.requestChanges.submit,
  queue: headDashboard.queue.title,
  returned: headDashboard.queue.reviewChangesRequested,
  publish: periodActions.publishLock.publishAndLock,
  publishTitle: periodActions.publishLock.publishTitle,
  publishAnyway: periodActions.publishLock.publishAnyway,
  publishedToast: periodDraft.errors.periodPublishedLocked,
  published: headReports.shell.lifecyclePublished,
  stillChanging: [headReports.page.stateLive, headReports.page.stateReopened],
} as const;

// The count of pending edits varies, so match every plural form of its status.
const UNSAVED_FORMS = Array.from(
  header.autosave.overviewUnsaved.matchAll(/\{#([^{}]*)\}/gu),
  (match) => String(match[1]),
);

export const SAVE_STATUS = {
  saved: [
    header.autosave.savedStatus,
    header.autosave.overviewAllSaved,
    header.autosave.formatAutosaved,
  ],
  savedAtPrefix: filled(header.autosave.formatSaved, { time: "" }),
  unsettled: [
    header.autosave.pendingStatus,
    header.autosave.savingStatus,
    header.autosave.errorStatus,
    header.autosave.offlineStatus,
    header.autosave.formatSaving,
    header.autosave.formatPending,
    header.autosave.formatError,
    header.autosave.overviewSaving,
    header.autosave.overviewSomeUnsaved,
    header.header.unsavedUpdate,
  ],
  unsettledCount: `^\\d+(?:${UNSAVED_FORMS.join("|")})$`,
} as const;

export function entryLine(product: string): string {
  return filled(editor.en.lc, { name: product, week: common.weeks.current });
}

export function entryForm(product: string): string {
  return filled(editor.en.aa, { name: product, week: editor.en.wc });
}

export function productName(product: string): string {
  return filled(overview.ln.ua, { kind: overview.sh.p, name: product });
}

export function editTrigger(text: string): string {
  return filled(overview.mt.ta, { text, action: overview.mt.et, week: common.weeks.current });
}

// A confirmed carried row is writable, so Done lands on its quick icon;
// that icon's name is what proves the status was written.
export function statusPrefix(text: string): string {
  return filled(overview.ctl.md, { text });
}

type HeadControl = "review" | "details" | "requestChanges" | "requestDialog";

export function headNames(leadName: string): Readonly<Record<HeadControl, string>> {
  const name = { name: leadName };
  return {
    review: filled(headDashboard.queue.reviewSectionAria, name),
    details: filled(headDashboard.queue.detailsFor, name),
    requestChanges: filled(headDashboard.actions.requestChangesAria, name),
    requestDialog: filled(review.review.requestChanges.titleFrom, name),
  };
}
