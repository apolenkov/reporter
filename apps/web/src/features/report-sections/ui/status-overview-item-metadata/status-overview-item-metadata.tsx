import type { JSX } from "react";

import type { AppLocale } from "../../../../i18n/config";
import { useTranslations } from "../../../../i18n/provider";
import { createTranslatorFor } from "../../../../i18n/translate";
import type { StatusOverviewItem } from "../../model/status-overview-next-step/status-overview";

const PROGRESS_KEYS: Readonly<
  Record<
    StatusOverviewItem["workflowStatus"],
    | "progress.planned"
    | "progress.inProgress"
    | "progress.paused"
    | "progress.postponed"
    | "progress.done"
  >
> = {
  planned: "progress.planned",
  in_progress: "progress.inProgress",
  paused: "progress.paused",
  postponed: "progress.postponed",
  done: "progress.done",
};

function unconfirmedLabel(
  status: StatusOverviewItem["workflowStatus"],
  t: ReturnType<typeof createTranslatorFor<"leadOverview">>,
): string | null {
  if (status === "planned") return t("mt.pn");
  if (status === "in_progress") return t("mt.cn");
  return null;
}

/** Status text for the accessible name, including the carried states. */
export function statusOverviewProgressLabel(
  item: StatusOverviewItem,
  locale: AppLocale = "en",
): string {
  const t = createTranslatorFor(locale, "leadOverview");
  const tc = createTranslatorFor(locale, "common");
  if (item.resolution) return tc("progress.wontDo");
  const unconfirmed =
    item.needsConfirmation === true ? unconfirmedLabel(item.workflowStatus, t) : null;
  if (unconfirmed !== null) return unconfirmed;
  if (item.source === "current" && item.workflowStatus === "planned") return t("sh.ns2");
  return tc(PROGRESS_KEYS[item.workflowStatus]);
}

/** The cancellation reason stays visible on a resolved (Won't do) item. */
export function ResolutionNote({
  item,
}: {
  readonly item: StatusOverviewItem;
}): JSX.Element | null {
  const t = useTranslations("leadOverview");
  if (!item.resolution) return null;
  return (
    <p className="basis-full break-words text-compact text-[var(--color-muted-foreground)]">
      {t("mt.rn", { reason: item.resolution.reason })}
    </p>
  );
}
