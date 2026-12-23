"use client";

import { Button } from "@weeklyreport/ui/components/ui/button";
import { ChevronDown } from "lucide-react";
import {
  type ComponentProps,
  type ComponentType,
  type JSX,
  useEffect,
  useId,
  useState,
} from "react";
import { flushSync } from "react-dom";

import { type AppTranslator, useAppLocale, useTranslations } from "../../../../i18n/provider";
import { PAUSED_PROGRESS } from "../../../../shared/lib/status/item-progress-presentation";
import { statusLabel } from "../../../../shared/lib/status/status-presentation";
import type { AccordionReviewContext } from "../../../review/index";
import type { ReviewedRow } from "../../../review/index";
import { activityHasRecords, type HeadActivityRecords } from "../../model/head-activity-records";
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
            className="select-none text-xs font-semibold leading-none text-[var(--color-muted-foreground)]"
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

// Paper has no button to open a record, so printing shows every one of them.
function useOpenWhilePrinting(): boolean {
  const [printing, setPrinting] = useState(false);
  useEffect(() => {
    const onBeforePrint = () => {
      flushSync(() => {
        setPrinting(true);
      });
    };
    const onAfterPrint = () => {
      setPrinting(false);
    };
    window.addEventListener("beforeprint", onBeforePrint);
    window.addEventListener("afterprint", onAfterPrint);
    return () => {
      window.removeEventListener("beforeprint", onBeforePrint);
      window.removeEventListener("afterprint", onAfterPrint);
    };
  }, []);
  return printing;
}

function activitySummary(card: HeadActivityRecords, t: AppTranslator<"leadOverview">): string {
  const parts = [
    { count: card.currentItems.length, key: "activitySummary.current" },
    { count: card.nextItems.length, key: "activitySummary.next" },
    { count: card.risks.length, key: "activitySummary.risks" },
    { count: card.decisions.length, key: "activitySummary.decisions" },
  ] as const;
  return parts
    .filter(({ count }) => count > 0)
    .map(({ count, key }) => t(key, { count }))
    .join(" · ");
}

export function ActivityRecordDetails({
  card,
  review,
  Row = ReadRow,
}: {
  readonly card: HeadActivityRecords;
  readonly review?: AccordionReviewContext | undefined;
  readonly Row?: ActivityReviewRow | undefined;
}): JSX.Element | null {
  const t = useTranslations("leadOverview");
  const id = useId();
  const [expanded, setExpanded] = useState(false);
  const summary = activitySummary(card, t);
  const hasRecords = activityHasRecords(card);
  const showDetails = useOpenWhilePrinting() || expanded;

  if (!hasRecords) return null;

  return (
    // On a wide card the button sits beside the note and the open records take the
    // full width below them, so the wrapper leaves both to the parent grid.
    <div className="mt-2 min-w-0 md:contents">
      <Button
        type="button"
        variant="bare"
        aria-label={t("ac.df", {
          summary,
          name: card.activityName,
          author: card.authorName,
        })}
        aria-expanded={showDetails}
        aria-controls={id}
        onClick={() => setExpanded(!expanded)}
        className="inline-flex min-h-[var(--touch-target-min)] md:col-start-2 md:row-start-1 md:justify-self-end w-fit max-w-full items-center gap-1.5 rounded-[var(--radius)] border border-[var(--color-border)] bg-[var(--color-card)] px-3 py-1.5 text-left text-compact font-semibold text-[var(--color-foreground)] hover:bg-[var(--color-surface-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)] [overflow-wrap:anywhere] hyphens-auto"
      >
        {summary}
        <ChevronDown
          aria-hidden="true"
          className={`h-4 w-4 shrink-0 transition-transform motion-reduce:transition-none ${
            expanded ? "rotate-180" : ""
          }`}
        />
      </Button>
      <div id={id} hidden={!showDetails} className="min-w-0 md:col-span-2 md:row-start-2">
        {showDetails ? <ActivityRecords card={card} review={review} Row={Row} /> : null}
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
