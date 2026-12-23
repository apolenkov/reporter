"use client";

import type { TrafficLightHistoryOutput } from "@weeklyreport/shared";
import type { JSX } from "react";

import { useAppLocale, useTranslations } from "../../../../i18n/provider";
import { formatPeriodRangeWithYear } from "../../../../shared/lib/format/format-date";
import { statusLabel } from "../../../../shared/lib/status/status-presentation";
import {
  summarizeTrendsChanges,
  type TrendsChanges,
  type TrendsRiskIncrease,
  type TrendsStatusChange,
} from "../../model/periods/trends-changes";

function StatusChangeList({
  changes,
}: {
  readonly changes: readonly TrendsStatusChange[];
}): JSX.Element {
  const locale = useAppLocale();
  const t = useTranslations("headDashboard");
  return (
    <ul className="mt-1 list-disc space-y-1 pl-5 text-sm">
      {changes.map((change) => (
        <li key={change.projectId}>
          {t("trends.statusChangeLine", {
            project: change.projectName,
            previous: statusLabel(change.previous, "screen", locale),
            current: statusLabel(change.current, "screen", locale),
          })}
        </li>
      ))}
    </ul>
  );
}

function NewRisksList({
  risks,
  otherNewRisks,
}: {
  readonly risks: readonly TrendsRiskIncrease[];
  readonly otherNewRisks: number;
}): JSX.Element {
  const t = useTranslations("headDashboard");
  return (
    <ul className="mt-1 list-disc space-y-1 pl-5 text-sm">
      {risks.map((risk) => (
        <li key={risk.projectId}>
          {t("trends.newRisksLine", {
            project: risk.projectName,
            risks: t("trends.newRisksCount", { count: risk.newRisks }),
          })}
        </li>
      ))}
      {otherNewRisks > 0 ? (
        <li>
          {t("trends.newRisksLine", {
            project: t("trends.risksWithoutProduct"),
            risks: t("trends.newRisksCount", { count: otherNewRisks }),
          })}
        </li>
      ) : null}
    </ul>
  );
}

function ChangesGroups({ changes }: { readonly changes: TrendsChanges }): JSX.Element {
  const t = useTranslations("headDashboard");
  return (
    <div className="space-y-3 break-words">
      {changes.improved.length > 0 ? (
        <div>
          <h3 className="text-sm font-semibold text-foreground">{t("trends.changesImproved")}</h3>
          <StatusChangeList changes={changes.improved} />
        </div>
      ) : null}
      {changes.worsened.length > 0 ? (
        <div>
          <h3 className="text-sm font-semibold text-foreground">{t("trends.changesWorsened")}</h3>
          <StatusChangeList changes={changes.worsened} />
        </div>
      ) : null}
      {changes.unknown.length > 0 ? (
        <div>
          <h3 className="text-sm font-semibold text-foreground">{t("trends.changesUnknown")}</h3>
          <StatusChangeList changes={changes.unknown} />
        </div>
      ) : null}
      {changes.newRisks.length > 0 || changes.otherNewRisks > 0 ? (
        <div>
          <h3 className="text-sm font-semibold text-foreground">{t("trends.changesNewRisks")}</h3>
          <NewRisksList risks={changes.newRisks} otherNewRisks={changes.otherNewRisks} />
        </div>
      ) : null}
    </div>
  );
}

const COMPARED_PERIODS = 2;

// The two newest reports can be weeks apart, so their dates are always named.
function ComparedPeriods({ periods }: Pick<TrafficLightHistoryOutput, "periods">): JSX.Element {
  const locale = useAppLocale();
  return (
    <p className="mb-3 text-sm text-muted-foreground">
      {periods
        .slice(-COMPARED_PERIODS)
        .map((period) => formatPeriodRangeWithYear(period.periodStart, period.periodEnd, locale))
        .join(" → ")}
    </p>
  );
}

function ChangesContent({
  history,
  changes,
}: {
  readonly history: Pick<TrafficLightHistoryOutput, "periods" | "rows" | "newRisksWithoutProduct">;
  readonly changes: TrendsChanges;
}): JSX.Element {
  const t = useTranslations("headDashboard");
  if (history.periods.length < COMPARED_PERIODS) {
    return <p className="text-sm text-muted-foreground">{t("trends.changesNoComparison")}</p>;
  }
  return (
    <>
      <ComparedPeriods periods={history.periods} />
      {changes.hasChanges ? (
        <ChangesGroups changes={changes} />
      ) : (
        <p className="text-sm">{t("trends.changesCalm")}</p>
      )}
    </>
  );
}

export function TrendsChangesBlock({
  history,
}: {
  readonly history: Pick<TrafficLightHistoryOutput, "periods" | "rows" | "newRisksWithoutProduct">;
}): JSX.Element {
  const t = useTranslations("headDashboard");
  const changes = summarizeTrendsChanges(history);
  return (
    <section aria-labelledby="trends-changes-heading" className="card-surface min-w-0 p-4 sm:p-6">
      <h2 id="trends-changes-heading" className="section-title mb-3">
        {t("trends.changesTitle")}
      </h2>
      <ChangesContent history={history} changes={changes} />
    </section>
  );
}
