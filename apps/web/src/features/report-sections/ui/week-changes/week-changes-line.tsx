import type { ItemWorkflowStatus } from "@weeklyreport/shared";
import type { JSX } from "react";

import { useTranslations } from "../../../../i18n/provider";
import type { WeekRecordChange } from "../../model/week-changes/week-record-changes";

type ProgressKey =
  | "progress.planned"
  | "progress.inProgress"
  | "progress.paused"
  | "progress.postponed"
  | "progress.done";

const STATUS_KEYS: Readonly<Record<ItemWorkflowStatus, ProgressKey>> = {
  planned: "progress.planned",
  in_progress: "progress.inProgress",
  paused: "progress.paused",
  postponed: "progress.postponed",
  done: "progress.done",
};

function workflowStatusKey(status: ItemWorkflowStatus): ProgressKey {
  return STATUS_KEYS[status];
}

export function WeekChangesLine({
  changes,
}: {
  readonly changes: readonly WeekRecordChange[];
}): JSX.Element {
  const t = useTranslations("leadOverview");
  const tc = useTranslations("common");
  const parts = changes.map((change) => {
    if (change.kind === "status") {
      return t("wc.status", { was: tc(workflowStatusKey(change.from)) });
    }
    if (change.kind === "text") return t("wc.text");
    if (change.kind === "risk-appeared") return t("wc.riskAdded");
    return t("wc.riskRemoved");
  });
  return (
    <p className="basis-full text-compact text-muted-foreground">
      {t("wc.label")} {parts.join(t("wc.sep"))}
    </p>
  );
}
