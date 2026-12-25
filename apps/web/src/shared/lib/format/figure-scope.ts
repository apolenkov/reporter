import type { AppTranslator } from "../../../i18n/provider";

type FigureScopeKey = "figures.draftsIncluded" | "figures.submittedOnly";

/** Which sections a figure counts: drafts too, or submitted ones only. */
export function figureScopeKey(includesDrafts: boolean): FigureScopeKey {
  return includesDrafts ? "figures.draftsIncluded" : "figures.submittedOnly";
}

export function figureScopeText(includesDrafts: boolean, t: AppTranslator<"common">): string {
  return t(figureScopeKey(includesDrafts));
}

/**
 * The scope note as its own sentence: the footer puts a period before it, so
 * the capital has to be in the text, not only in the style.
 */
export function figureScopeSentence(includesDrafts: boolean, t: AppTranslator<"common">): string {
  const note = figureScopeText(includesDrafts, t);
  return `${note.charAt(0).toUpperCase()}${note.slice(1)}`;
}
