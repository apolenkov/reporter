import type { ReportSectionReadModel } from "@weeklyreport/shared";

import type { AppLocale } from "../../../i18n/config";
import type { CrossAuthorContentRow } from "../../report-sections";
import type { SectionSlideModel } from "./section-slide-contracts";
import {
  type applyForeignProductHealth,
  crossAuthorContentToSlideForeign,
  mergeForeignSlideContent,
} from "./section-slide-foreign";
import { buildSectionSlideModel } from "./section-slide-model/section-slide-model";

interface LeadDeckModelOptions {
  readonly showOwnerBadges?: boolean;
  readonly locale?: AppLocale;
}

// Each step returns new objects — the cached section is never mutated so
// Everyone content stays view-only.
export function buildLeadDeckModel(
  section: ReportSectionReadModel,
  foreignHealth: Parameters<typeof applyForeignProductHealth>[1],
  foreignContentRows: readonly CrossAuthorContentRow[],
  options: boolean | LeadDeckModelOptions = true,
): SectionSlideModel {
  const showOwnerBadges =
    typeof options === "boolean" ? options : (options.showOwnerBadges ?? true);
  const locale = typeof options === "boolean" ? "en" : (options.locale ?? "en");
  // The grid gets the foreign rows WITH author identity and the health fold
  // pre-applied (both inside buildSectionSlideModel), so its cards, legend and
  // header stats agree with the deck chrome.
  const base = buildSectionSlideModel(section, {
    foreign: foreignContentRows,
    foreignHealth,
    showOwnerBadges,
    locale,
  });
  if (foreignContentRows.length === 0) return base;
  // The aggregate string lists keep deck chrome (carousel counts and tone)
  // consistent with the product-level merged content.
  return mergeForeignSlideContent(base, crossAuthorContentToSlideForeign(foreignContentRows));
}
