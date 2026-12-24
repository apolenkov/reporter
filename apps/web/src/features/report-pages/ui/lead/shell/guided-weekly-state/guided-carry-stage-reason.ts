import type { AppLocale } from "../../../../../../i18n/config";
import type { createTranslatorFor } from "../../../../../../i18n/translate";
import { stageDisplayName } from "../../../../../../shared/lib/format/stage/stage-label";
import type { StatusOverviewUnit } from "../../../../../report-sections";

interface ReasonCopy {
  readonly t: ReturnType<typeof createTranslatorFor<"leadPeriod">>;
  readonly locale: AppLocale;
}

function missingStagesReason(missing: readonly string[], { t, locale }: ReasonCopy): string | null {
  if (missing.length === 1) {
    return t("guided.stageMissing", { stage: stageDisplayName(missing[0] ?? "", locale) });
  }
  if (missing.length > 1) {
    return t("guided.stagesMissing", {
      stages: missing.map((stage) => stageDisplayName(stage, locale)).join(", "),
    });
  }
  return null;
}

// Why a record cannot be placed in the unit as it stands; null when it can.
export function carryStageReason(
  unit: StatusOverviewUnit | undefined,
  stageNames: readonly string[],
  copy: ReasonCopy,
): string | null {
  if (!unit || unit.historical || unit.kind !== "product") return null;
  const owned = new Set(unit.stages.map((stage) => stage.name));
  if (stageNames.length === 0) {
    return owned.size === 0 ? copy.t("guided.noStagesForProduct") : copy.t("guided.noStageToCarry");
  }
  return missingStagesReason(
    stageNames.filter((stage) => !owned.has(stage)),
    copy,
  );
}
