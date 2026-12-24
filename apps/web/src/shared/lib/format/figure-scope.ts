import type { AppTranslator } from "../../../i18n/provider";

type FigureScopeKey = "figures.draftsIncluded" | "figures.submittedOnly";

/** Which sections a figure counts: drafts too, or submitted ones only. */
export function figureScopeKey(includesDrafts: boolean): FigureScopeKey {
  return includesDrafts ? "figures.draftsIncluded" : "figures.submittedOnly";
}

export function figureScopeText(includesDrafts: boolean, t: AppTranslator<"common">): string {
  return t(figureScopeKey(includesDrafts));
}
