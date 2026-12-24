"use client";

import {
  type ComponentProps,
  type ComponentType,
  type Dispatch,
  type JSX,
  type SetStateAction,
  useId,
  useState,
} from "react";

import { type AppTranslator, useAppLocale, useTranslations } from "../../../../i18n/provider";
import { useHydratedClient } from "../../../../shared/hooks/browser/use-hydrated-client";
import { usePrinting } from "../../../../shared/hooks/browser/use-printing";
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
import { ActivityDisclosureButton, ActivityItemMeta } from "./activity-record-parts";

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

type ActivityItemRecord = HeadActivityRecords["currentItems"][number];
type ActivityRiskRecord = HeadActivityRecords["risks"][number];

interface ActivityRowsProps {
  readonly card: HeadActivityRecords;
  readonly review: AccordionReviewContext | undefined;
  readonly Row: ActivityReviewRow;
}

interface ActivityItemProps extends ActivityRowsProps {
  readonly item: ActivityItemRecord;
  readonly index: number;
}

interface ActivityRiskProps extends ActivityRowsProps {
  readonly risk: ActivityRiskRecord;
}

function activityItemProjected(
  item: ActivityItemRecord,
  card: HeadActivityRecords,
  status: ReturnType<typeof deriveItemStatus>,
) {
  return {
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
}

function activityRiskProjected(risk: ActivityRiskRecord, card: HeadActivityRecords) {
  return {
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
}

function ActivityItem({ item, index, card, review, Row }: ActivityItemProps) {
  const tc = useTranslations("common");
  const locale = useAppLocale();
  const status = deriveItemStatus(item);
  const statusText = itemStatusText(status, tc, locale);
  const projected = activityItemProjected(item, card, status);
  return (
    <Row review={review} anchor={{ itemId: projected.id }} record={projected} subject={item.text}>
      <div className="min-w-0 space-y-1 py-2">
        <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--color-muted-foreground)]">
          <ActivityItemMeta item={item} index={index} status={status} statusText={statusText} />
        </div>
        <ItemRecordContent item={projected} />
      </div>
    </Row>
  );
}

function ActivityRisk({ risk, card, review, Row }: ActivityRiskProps) {
  const tc = useTranslations("common");
  const projected = activityRiskProjected(risk, card);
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

// The arrow takes the row's last column and the open records the full width
// below, so the wrapper leaves both to the parent grid. Paper has no button to
// open a record, so printing shows every one of them.
interface ActivityRecordDetailsProps {
  readonly card: HeadActivityRecords;
  readonly review?: AccordionReviewContext | undefined;
  readonly Row?: ActivityReviewRow | undefined;
}

// Paper has no button to open a record, so printing shows every one of them.
// Flips the disclosure from the value this render showed, as before.
function disclosureToggle(
  setExpanded: Dispatch<SetStateAction<boolean>>,
  expanded: boolean,
): () => void {
  return () => {
    setExpanded(!expanded);
  };
}

export function ActivityRecordDetails({
  card,
  review,
  Row = ReadRow,
}: ActivityRecordDetailsProps): JSX.Element | null {
  const t = useTranslations("leadOverview");
  const id = useId();
  const [expanded, setExpanded] = useState(false);
  const hydrated = useHydratedClient();
  const summary = activitySummary(card, t);
  const hasRecords = activityHasRecords(card);
  const showDetails = usePrinting() || expanded;
  if (!hasRecords) return null;
  return (
    <div className="contents">
      <ActivityDisclosureButton
        summary={summary}
        card={card}
        controlsId={id}
        hydrated={hydrated}
        expanded={expanded}
        showDetails={showDetails}
        onToggle={disclosureToggle(setExpanded, expanded)}
      />
      <div id={id} hidden={!showDetails} className="col-span-full min-w-0">
        {showDetails ? <ActivityRecords card={card} review={review} Row={Row} /> : null}
      </div>
    </div>
  );
}

function ActivityItemSection(
  props: ActivityRowsProps & {
    readonly label: string;
    readonly items: readonly ActivityItemRecord[];
  },
) {
  return (
    <section aria-label={props.label}>
      <h3 className="text-sm font-semibold">{props.label}</h3>
      {sortByPriorityRank(props.items).map((item, index) => (
        <ActivityItem
          Row={props.Row}
          key={item.id}
          item={item}
          index={index}
          card={props.card}
          review={props.review}
        />
      ))}
    </section>
  );
}

function ActivityRiskSection({ card, review, Row }: ActivityRowsProps) {
  const t = useTranslations("leadOverview");
  if (card.risks.length === 0) return null;
  return (
    <section aria-label={t("sh.rb")}>
      <h3 className="text-sm font-semibold">{t("sh.rb")}</h3>
      {card.risks.map((risk) => (
        <ActivityRisk Row={Row} key={risk.id} risk={risk} card={card} review={review} />
      ))}
    </section>
  );
}

function ActivityDecisionRow({
  card,
  decision,
  review,
  Row,
}: ActivityRowsProps & { readonly decision: HeadActivityRecords["decisions"][number] }) {
  return (
    <Row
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
  );
}

function ActivityDecisionSection({ card, review, Row }: ActivityRowsProps) {
  const t = useTranslations("leadOverview");
  if (card.decisions.length === 0) return null;
  return (
    <section aria-label={t("ac.dc")}>
      <h3 className="text-sm font-semibold">{t("ac.dc")}</h3>
      {card.decisions.map((decision) => (
        <ActivityDecisionRow
          key={recordId(decision)}
          decision={decision}
          card={card}
          review={review}
          Row={Row}
        />
      ))}
    </section>
  );
}

function ActivityRecords({ card, review, Row }: ActivityRowsProps) {
  const t = useTranslations("leadOverview");
  const itemSections = [
    { key: "current", label: t("ac.cu"), items: card.currentItems },
    { key: "next", label: t("ac.nx"), items: card.nextItems },
  ] as const;
  return (
    <div className="space-y-3 border-t border-[var(--color-border-subtle)] pt-3">
      {itemSections.map(({ key, label, items }) =>
        items.length > 0 ? (
          <ActivityItemSection
            key={key}
            label={label}
            items={items}
            card={card}
            review={review}
            Row={Row}
          />
        ) : null,
      )}
      <ActivityRiskSection card={card} review={review} Row={Row} />
      <ActivityDecisionSection card={card} review={review} Row={Row} />
    </div>
  );
}
