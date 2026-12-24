import type { AppLocale } from "../../../../i18n/config";
import { createTranslatorFor } from "../../../../i18n/translate";

type StageLabelKey =
  "planning" | "analysis" | "design" | "development" | "testing" | "devops" | "support";

const STAGE_KEYS: Readonly<Record<string, StageLabelKey>> = {
  Planning: "planning",
  Analysis: "analysis",
  Design: "design",
  Development: "development",
  Testing: "testing",
  DevOps: "devops",
  Support: "support",
};

// Stored stage names are canonical English values; only their visible label is
// translated. Unknown or user-entered names stay verbatim.
export function stageDisplayName(stageName: string, locale: AppLocale = "en"): string {
  const key = STAGE_KEYS[stageName];
  return key === undefined
    ? stageName
    : createTranslatorFor(locale, "common")(`stageLabels.${key}`);
}

export function stageDisplayList(stageNames: readonly string[], locale: AppLocale = "en"): string {
  return stageNames.map((name) => stageDisplayName(name, locale)).join(", ");
}
