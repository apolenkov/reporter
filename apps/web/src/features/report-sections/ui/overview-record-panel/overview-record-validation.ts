import { safeText } from "@weeklyreport/shared";

import type { AppTranslator } from "../../../../i18n/provider";
import type { ActiveRecordEditor } from "../overview-record-context/overview-record-context";

export type RecordFields = ReturnType<ActiveRecordEditor["store"]["getSnapshot"]>;

// Null means the text itself is acceptable.
function textError(text: string, t: AppTranslator<"leadOverview">): string | null {
  if (!text.trim()) return t("rec.te");
  const parsed = safeText().safeParse(text);
  if (!parsed.success) {
    return parsed.error.issues[0]?.message ?? t("rec.ct");
  }
  return null;
}

function completedPlan(value: RecordFields): boolean {
  return value.status === "completed" && !!value.nextStepText.trim();
}

function recordError(
  value: RecordFields,
  owned: readonly string[],
  t: AppTranslator<"leadOverview">,
): string {
  if (completedPlan(value)) return t("ed.cn");
  if (value.nextStepText.trim() && !safeText().safeParse(value.nextStepText).success) {
    return t("rec.cn");
  }
  if (
    value.parent.kind === "product" &&
    (value.stageNames.length === 0 || value.stageNames.some((name) => !owned.includes(name)))
  ) {
    return t("rec.cs");
  }
  return "";
}

export function validationError(
  value: RecordFields,
  { step, owned }: { readonly step: boolean; readonly owned: readonly string[] },
  t: AppTranslator<"leadOverview">,
): string {
  const text = step ? value.nextStepText : value.text;
  return textError(text, t) ?? (step ? "" : recordError(value, owned, t));
}
