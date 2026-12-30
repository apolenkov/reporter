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

interface RecordChecks {
  readonly step: boolean;
  readonly owned: readonly string[];
  readonly isUnstaged: ActiveRecordEditor["isUnstaged"];
}

function recordError(
  value: RecordFields,
  checks: RecordChecks,
  t: AppTranslator<"leadOverview">,
): string {
  if (completedPlan(value)) return t("ed.cn");
  if (value.nextStepText.trim() && !safeText().safeParse(value.nextStepText).success) {
    return t("rec.cn");
  }
  return stageError(value, checks, t);
}

function stageError(
  value: RecordFields,
  { owned, isUnstaged }: RecordChecks,
  t: AppTranslator<"leadOverview">,
) {
  if (value.parent.kind !== "product") return "";
  const valid =
    value.stageNames.length === 0
      ? isUnstaged?.(value.parent.id)
      : value.stageNames.every((name) => owned.includes(name));
  return valid ? "" : t("rec.cs");
}

export function validationError(
  value: RecordFields,
  checks: RecordChecks,
  t: AppTranslator<"leadOverview">,
): string {
  const text = checks.step ? value.nextStepText : value.text;
  return textError(text, t) ?? (checks.step ? "" : recordError(value, checks, t));
}
