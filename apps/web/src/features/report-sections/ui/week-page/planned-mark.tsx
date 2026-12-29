import { CircleDashed, CircleHelp } from "lucide-react";
import type { JSX } from "react";

import { useTranslations } from "../../../../i18n/provider";
import { StaticStatusIcon } from "../overview-record-context/overview-status-trigger";
import { useOverviewLayout } from "./overview-layout-context";

/** A plan has no editable status. Its dashed ring names the plan on hover or tap. */
export function PlannedMark(): JSX.Element | null {
  const t = useTranslations("common");
  if (useOverviewLayout() !== "week-page") return null;
  return (
    <StaticStatusIcon label={t("progress.planned")}>
      <CircleDashed aria-hidden="true" className="size-4 text-muted-foreground" />
    </StaticStatusIcon>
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
    <StaticStatusIcon label={t("mt.na")}>
      <CircleHelp aria-hidden="true" className="size-4 text-muted-foreground" />
    </StaticStatusIcon>
  );
}
