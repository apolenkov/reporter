import { CircleDashed, CircleHelp } from "lucide-react";
import type { JSX } from "react";

import { useTranslations } from "../../../../i18n/provider";
import { useOverviewLayout } from "./overview-layout-context";

/** Decoration only: a planned record has no status yet, the week page shows a dashed ring. */
export function PlannedMark(): JSX.Element | null {
  if (useOverviewLayout() !== "week-page") return null;
  return (
    <span
      aria-hidden="true"
      className="inline-flex size-[var(--touch-target-min)] shrink-0 items-center justify-center"
    >
      <CircleDashed className="size-4 text-muted-foreground" />
    </span>
  );
}

/** A plan of last week the lead never answered, in a report that is only read. */
export function UnansweredMark(): JSX.Element {
  const t = useTranslations("leadOverview");
  if (useOverviewLayout() !== "week-page")
    return (
      <span>
        <span role="img" aria-label={t("mt.no")}>
          ?
        </span>{" "}
        {t("mt.na")}
      </span>
    );
  return (
    <>
      <span
        aria-hidden="true"
        className="inline-flex size-[var(--touch-target-min)] shrink-0 items-center justify-center"
      >
        <CircleHelp className="size-5 text-muted-foreground" />
      </span>
      <span className="order-last text-compact text-muted-foreground">{t("mt.na")}</span>
    </>
  );
}
