"use client";

import { type ComponentProps, type ComponentType, type JSX, useId, useState } from "react";

import { type AppTranslator, useAppLocale, useTranslations } from "../../../../i18n/provider";
import { PAUSED_PROGRESS } from "../../../../shared/lib/status/item-progress-presentation";
import { statusLabel } from "../../../../shared/lib/status/status-presentation";
import type { AccordionReviewContext } from "../../../review/index";
import type { ReviewedRow } from "../../../review/index";
import type { HeadActivityRecords } from "../../model/head-activity-records";
import { deriveItemStatus } from "../../model/item-status/item-status";
import { sortByPriorityRank } from "../../model/priority/priority-sort";
import {
  DecisionRecordContent,
  ItemRecordContent,
  RiskRecordContent,
} from "../records/report-record-rows";
import { RowOrderNumber } from "../status-overview-item-metadata/status-overview-lineage-row";

function recordId(record: { readonly id?: string | undefined }): string {
  if (!record.id) throw new Error("Report record is missing id");
  return record.id;
}

export type ActivityReviewRow = ComponentType<ComponentProps<typeof ReviewedRow>>;
function ReadRow({ children }: ComponentProps<ActivityReviewRow>) {
  return children;
}

const PROGRESS_LABEL_KEYS = {
  "in-progress": "progress.inProgress",
  completed: "progress.done",
  planned: "progress.planned",
  paused: "progress.paused",
  postponed: "progress.postponed",
} as const;

function itemStatusText(
  status: ReturnType<typeof deriveItemStatus>,
  tc: AppTranslator<"common">,
  locale: ReturnType<typeof useAppLocale>,
): string {
  if (status === "at-risk" || status === "blocked") return statusLabel(status, "screen", locale);
  return tc(PROGRESS_LABEL_KEYS[status]);
}

function ActivityItem({
  item,
  index,
  card,
  review,
  Row,
}: {
  readonly item: HeadActivityRecords["currentItems"][number];
  readonly index: number;
  readonly card: HeadActivityRecords;
  readonly review: AccordionReviewContext | undefined;
  readonly Row: ActivityReviewRow;
}) {
  const t = useTranslations("leadOverview");
  const tc = useTranslations("common");
  const locale = useAppLocale();
  const status = deriveItemStatus(item);
  const statusText = itemStatusText(status, tc, locale);
  const projected = {
    id: recordId(item),
    text: item.text,
    stage: "",
    stageLead: "",
    owner: card.authorName,
    status,
    canReview: card.canReview,
    comments: item.comments ?? [],
    priorityRank: item.priorityRank ?? null,
    nextStepText: item.nextStepText ?? null,
    resolution: item.resolution ?? null,
    outcomeHistory: item.outcomeHistory ?? [],
  };
  return (
    <Row review={review} anchor={{ itemId: projected.id }} record={projected} subject={item.text}>
      <div className="min-w-0 space-y-1 py-2">
        <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--color-muted-foreground)]">
          <RowOrderNumber
            index={index}
            className="select-none text-xs font-semibold tabular-nums leading-none text-[var(--color-muted-foreground)]"
          />
          {item.priorityRank != null ? (
            <span>{t("sh.pr", { rank: item.priorityRank })}</span>
          ) : null}
          <span className={status === "paused" ? PAUSED_PROGRESS.className : undefined}>
            {statusText}
          </span>
        </div>
        <ItemRecordContent item={projected} />
      </div>
    </Row>
  );
}

function ActivityRisk({
  risk,
  card,
  review,
  Row,
}: {
  readonly risk: HeadActivityRecords["risks"][number];
  readonly card: HeadActivityRecords;
  readonly review: AccordionReviewContext | undefined;
  readonly Row: ActivityReviewRow;
}) {
  const tc = useTranslations("common");
  const projected = {
    ...risk,
    id: recordId(risk),
    comments: risk.comments ?? [],
    badge: "",
    stage: "",
    owner: card.authorName,
    problem: risk.risk,
    text: risk.risk,
    canReview: card.canReview,
  };
  return (
    <Row review={review} anchor={{ riskId: projected.id }} record={projected} subject={risk.risk}>
      <div className="min-w-0 space-y-1 py-2">
        <span
          className={
            risk.severity === "blocked"
              ? "text-xs text-[var(--color-destructive)]"
              : "text-xs text-[var(--color-status-at-risk-fg)]"
          }
        >
          {risk.severity === "blocked" ? tc("statuses.blocked") : tc("statuses.atRisk")}
        </span>
        <RiskRecordContent risk={projected} />
      </div>
    </Row>
  );
}

export function ActivityRecordDetails({
  card,
  review,
  Row = ReadRow,
}: {
  readonly card: HeadActivityRecords;
  readonly review?: AccordionReviewContext | undefined;
  readonly Row?: ActivityReviewRow | undefined;
}): JSX.Element {
  const t = useTranslations("leadOverview");
  const id = useId();
  const [expanded, setExpanded] = useState(false);
  return (
    <div className="mt-2 min-w-0">
      <button
        type="button"
        aria-label={t("ac.df", { name: card.activityName, author: card.authorName })}
        aria-expanded={expanded}
        aria-controls={id}
        onClick={() => setExpanded(!expanded)}
        className="min-h-[var(--touch-target-min)] max-w-full rounded-[var(--radius-sm)] text-left text-xs font-medium text-[var(--color-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)] [overflow-wrap:anywhere]"
      >
        {t("ac.c", {
          current: card.currentItems.length,
          next: card.nextItems.length,
          risks: card.risks.length,
          decisions: card.decisions.length,
        })}
      </button>
      <div id={id} hidden={!expanded}>
        {expanded ? <ActivityRecords card={card} review={review} Row={Row} /> : null}
      </div>
    </div>
  );
}

function ActivityRecords({
  card,
  review,
  Row,
}: {
  readonly card: HeadActivityRecords;
  readonly review: AccordionReviewContext | undefined;
  readonly Row: ActivityReviewRow;
}) {
  const t = useTranslations("leadOverview");
  const itemSections = [
    { key: "current", label: t("ac.cu"), items: card.currentItems },
    { key: "next", label: t("ac.nx"), items: card.nextItems },
  ] as const;
  return (
    <div className="space-y-3 border-t border-[var(--color-border-subtle)] pt-3">
      {itemSections.map(({ key, label, items }) =>
        items.length > 0 ? (
          <section key={key} aria-label={label}>
            <h3 className="text-sm font-semibold">{label}</h3>
            {sortByPriorityRank(items).map((item, index) => (
              <ActivityItem
                Row={Row}
                key={item.id}
                item={item}
                index={index}
                card={card}
                review={review}
              />
            ))}
          </section>
        ) : null,
      )}
      {card.risks.length > 0 ? (
        <section aria-label={t("sh.rb")}>
          <h3 className="text-sm font-semibold">{t("sh.rb")}</h3>
          {card.risks.map((risk) => (
            <ActivityRisk Row={Row} key={risk.id} risk={risk} card={card} review={review} />
          ))}
        </section>
      ) : null}
      {card.decisions.length > 0 ? (
        <section aria-label={t("ac.dc")}>
          <h3 className="text-sm font-semibold">{t("ac.dc")}</h3>
          {card.decisions.map((decision) => (
            <Row
              key={recordId(decision)}
              review={review}
              anchor={{ decisionId: recordId(decision) }}
              record={{
                comments: decision.comments ?? [],
                canReview: card.canReview,
              }}
              subject={decision.text}
            >
              <DecisionRecordContent
                decision={{
                  id: recordId(decision),
                  text: decision.text,
                  owner: decision.owner,
                  badge: "",
                }}
              />
            </Row>
          ))}
        </section>
      ) : null}
    </div>
  );
}
