import type { AppLocale } from "../../../../../i18n/config";
import { createTranslatorFor } from "../../../../../i18n/translate";
import type { AutosaveState } from "../../../../report-sections/client";

interface AutosaveCopy {
  readonly status: string;
  readonly readiness: string;
}

function autosaveCopy(state: AutosaveState, locale: AppLocale): AutosaveCopy {
  const t = createTranslatorFor(locale, "leadHeader");
  if (state === "pending") {
    return { status: t("autosave.pendingStatus"), readiness: t("autosave.pendingReadiness") };
  }
  if (state === "saving") {
    return { status: t("autosave.savingStatus"), readiness: t("autosave.savingReadiness") };
  }
  if (state === "error") {
    return { status: t("autosave.errorStatus"), readiness: t("autosave.errorReadiness") };
  }
  // idle and saved share the same copy; one branch so they cannot drift apart.
  return { status: t("autosave.savedStatus"), readiness: t("autosave.savedReadiness") };
}

const OFFLINE_STATUS_KEY = "autosave.offlineStatus" as const;

export const OFFLINE_SAVING_STATUS = createTranslatorFor("en", "leadHeader")(OFFLINE_STATUS_KEY);

export function autosaveStatusCopy(
  state: AutosaveState,
  online = true,
  locale: AppLocale = "en",
): string {
  if (state === "saving" && !online)
    return createTranslatorFor(locale, "leadHeader")(OFFLINE_STATUS_KEY);
  return autosaveCopy(state, locale).status;
}

export function autosaveReadinessCopy(
  state: AutosaveState,
  online = true,
  locale: AppLocale = "en",
): string {
  if (state === "saving" && !online)
    return createTranslatorFor(locale, "leadHeader")("autosave.offlineReadiness");
  return autosaveCopy(state, locale).readiness;
}

interface OverviewSaveStatusInput {
  readonly outcomePending: boolean;
  readonly unsavedCount: number;
  // null when there is no editable draft (read-only or not ready).
  readonly autosaveState: AutosaveState | null;
  readonly online: boolean;
}

// Overview header status. A save held back by a lost connection outranks the
// open-editor copy: the lead must learn the update is paused, not just unsaved.
export function overviewSaveStatus(
  { outcomePending, unsavedCount, autosaveState, online }: OverviewSaveStatusInput,
  locale: AppLocale = "en",
): string | undefined {
  const t = createTranslatorFor(locale, "leadHeader");
  if (outcomePending) return t("autosave.overviewSaving");
  if (autosaveState === "saving" && !online) return t(OFFLINE_STATUS_KEY);
  if (autosaveState === "saving") return t("autosave.overviewSaving");
  if (autosaveState === "error") return t("autosave.overviewSomeUnsaved");
  if (unsavedCount) return t("autosave.overviewUnsaved", { count: unsavedCount });
  if (autosaveState === "pending") return t("autosave.overviewUnsaved", { count: 1 });
  return autosaveState === null ? undefined : t("autosave.overviewAllSaved");
}
