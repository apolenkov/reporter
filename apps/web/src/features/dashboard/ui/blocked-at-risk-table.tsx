"use client";

import { Button } from "@weeklyreport/ui/components/ui/button";
import { OctagonX } from "lucide-react";
import { type JSX, useId, useState } from "react";

import { useAppLocale, useTranslations } from "../../../i18n/provider";
import { figureScopeKey } from "../../../shared/lib/format/figure-scope";
import { unbackedMarkText } from "../../../shared/lib/format/unbacked-mark";
import { statusLabel } from "../../../shared/lib/status/status-presentation";
import { ToggleLabel } from "../../../shared/ui/layout/toggle-label";
import { WholeWords } from "../../../shared/ui/layout/whole-words";
import type { BlockedAtRiskItem } from "../model/dashboard";
import { keyIssues } from "../model/dashboard-escalations";
import { reportHref } from "./dashboard-source-slot/lead-row-format";
import {
  HOT_EXPANDED_ROW_CLASS,
  HOT_HEADER_CLASS,
  HOT_ROW_CLASS,
  HOT_TITLE_CLASS,
} from "./week-page/dashboard-hot-classes";
import { unbrokenName } from "./week-page/unbroken-name";

const PREVIEW_LIMIT = 3;
const SEVERITY_ORDER = { blocked: 0, "at-risk": 1 } as const;

function stageAndAssignee({ stage, assignee }: BlockedAtRiskItem): string {
  const name = unbrokenName(assignee);
  return stage ? `${stage} · ${name}` : name;
}

function orderBySeverity(items: readonly BlockedAtRiskItem[]): readonly BlockedAtRiskItem[] {
  return items.toSorted(
    (left, right) => SEVERITY_ORDER[left.severity] - SEVERITY_ORDER[right.severity],
  );
}

interface BlockedAtRiskTableProps {
  readonly items: readonly BlockedAtRiskItem[];
  readonly expanded?: boolean | undefined;
  readonly onExpandedChange?: ((expanded: boolean) => void) | undefined;
}

function SeverityMark({ severity }: { readonly severity: BlockedAtRiskItem["severity"] }) {
  const locale = useAppLocale();
  return (
    <span
      className={`inline-flex items-center gap-1.5 text-sm ${
        severity === "blocked"
          ? "font-semibold text-[var(--color-destructive-emphasis)]"
          : "text-[var(--color-foreground)]"
      }`}
    >
      {severity === "blocked" ? (
        <OctagonX aria-hidden="true" className="size-4 shrink-0" />
      ) : (
        <span
          aria-hidden="true"
          className="mx-1 size-2 shrink-0 rounded-full bg-[var(--color-status-dot-at-risk)]"
        />
      )}
      {statusLabel(severity, "screen", locale)}
    </span>
  );
}

function issueHref(item: BlockedAtRiskItem) {
  if (!item.reportId) return undefined;
  const report = reportHref(item.reportId, item.authorId);
  return item.riskId
    ? `${report}&scope=lead#report-risk-${encodeURIComponent(item.riskId)}`
    : report;
}

function IssueRow({
  item,
  repeated,
}: {
  readonly item: BlockedAtRiskItem;
  readonly repeated: boolean;
}) {
  return (
    <li>
      <a
        href={issueHref(item)}
        className={`${HOT_ROW_CLASS} hover:underline focus-visible:outline-2 focus-visible:outline-[var(--color-ring)]`}
        data-blocked-row={item.severity}
      >
        <SeverityMark severity={item.severity} />
        <span className={repeated ? "sr-only" : "min-w-0 break-words text-sm font-semibold"}>
          <WholeWords text={item.product} />
        </span>
        <span className="min-w-0 basis-full break-words text-sm @[52rem]:col-start-3">
          {item.description}
        </span>
        <span className="min-w-0 break-words text-compact text-[var(--color-muted-foreground)] @[52rem]:text-right">
          {stageAndAssignee(item)}
        </span>
      </a>
    </li>
  );
}

function IssueList({
  contentId,
  items,
}: {
  readonly contentId: string;
  readonly items: readonly BlockedAtRiskItem[];
}) {
  return (
    <ul id={contentId}>
      {keyIssues(items).map(({ item, key }, index) => (
        <IssueRow
          key={key}
          item={item}
          repeated={
            item.productId === items[index - 1]?.productId &&
            item.product === items[index - 1]?.product
          }
        />
      ))}
    </ul>
  );
}

function ProductNote({ items }: { readonly items: readonly BlockedAtRiskItem[] }) {
  const locale = useAppLocale();
  const t = useTranslations("headDashboard");
  const marks = new Set(items.map((item) => item.unbackedMark));
  if (items.some((item) => item.description.trim())) marks.delete("yellow");
  if (items.some((item) => item.severity === "blocked" && item.description.trim()))
    marks.delete("red");
  return [...marks].map((mark) =>
    mark ? (
      <span
        key={mark}
        className="block break-words text-compact text-[var(--color-muted-foreground)]"
      >
        {mark === "yellow" ? t("hot.missingReason") : unbackedMarkText(mark, locale)}
      </span>
    ) : null,
  );
}

function ProductHeader({
  name,
  items,
}: {
  readonly name: string;
  readonly items: readonly BlockedAtRiskItem[];
}) {
  return (
    <header className="mb-2 min-w-0">
      <h3 className="break-words text-sm font-semibold">
        <WholeWords text={name} />
      </h3>
      <ProductNote items={items} />
    </header>
  );
}

function ExpandedIssueRow({ item }: { readonly item: BlockedAtRiskItem }) {
  return (
    <li>
      <a href={issueHref(item)} data-blocked-row={item.severity} className={HOT_EXPANDED_ROW_CLASS}>
        <SeverityMark severity={item.severity} />
        <span className="min-w-0 basis-full break-words text-sm">{item.description}</span>
        <span className="min-w-0 break-words text-compact text-[var(--color-muted-foreground)]">
          {stageAndAssignee(item)}
        </span>
      </a>
    </li>
  );
}

function ProductIssues({ items }: { readonly items: readonly BlockedAtRiskItem[] }) {
  const first = items[0];
  if (!first) return null;
  return (
    <li className="min-w-0">
      <ProductHeader name={first.product} items={items} />
      <ul>
        {keyIssues(items).map(({ item, key }) => (
          <ExpandedIssueRow key={key} item={item} />
        ))}
      </ul>
    </li>
  );
}

function ExpandedIssueList({
  contentId,
  items,
}: {
  readonly contentId: string;
  readonly items: readonly BlockedAtRiskItem[];
}) {
  return (
    <ul id={contentId} className="space-y-4">
      {[...Map.groupBy(items, (item) => item.productId)].map(([id, group]) => (
        <ProductIssues key={id} items={group} />
      ))}
    </ul>
  );
}

function useExpansion({
  expanded,
  onExpandedChange,
}: Pick<BlockedAtRiskTableProps, "expanded" | "onExpandedChange">) {
  const [localExpanded, setLocalExpanded] = useState(false);
  const isExpanded = expanded ?? localExpanded;
  function toggleExpanded(): void {
    if (expanded === undefined) setLocalExpanded(!isExpanded);
    onExpandedChange?.(!isExpanded);
  }
  return { isExpanded, toggleExpanded, contentId: useId() };
}

function DraftsNote({ includesDrafts }: { readonly includesDrafts: boolean | undefined }) {
  const tc = useTranslations("common");
  if (includesDrafts === undefined) return null;
  return (
    <span className="text-compact text-[var(--color-muted-foreground)] max-sm:order-1 max-sm:basis-full">
      {tc(figureScopeKey(includesDrafts))}
    </span>
  );
}

interface HotHeaderProps {
  readonly includesDrafts: boolean | undefined;
  readonly total: number;
  readonly expanded: boolean;
  readonly contentId: string;
  readonly onToggle: () => void;
}

function HotHeader({ includesDrafts, total, expanded, contentId, onToggle }: HotHeaderProps) {
  const t = useTranslations("headDashboard");
  return (
    <div className={HOT_HEADER_CLASS}>
      <h2 id="blocked-at-risk-heading" className={HOT_TITLE_CLASS}>
        {t("hot.title")}
      </h2>
      <DraftsNote includesDrafts={includesDrafts} />
      {total > PREVIEW_LIMIT ? (
        <Button
          type="button"
          variant="bare"
          aria-expanded={expanded}
          aria-controls={contentId}
          onClick={onToggle}
          className="ml-auto inline-flex min-h-[var(--touch-target-min)] items-center text-sm font-semibold text-[var(--color-brand-accent)]"
        >
          <ToggleLabel
            active={expanded}
            on={t("escalations.collapse")}
            off={t("hot.showAll", { count: total })}
          />
        </Button>
      ) : null}
    </div>
  );
}

export function BlockedAtRiskTable(table: BlockedAtRiskTableProps): JSX.Element | null {
  const { items } = table;
  const { isExpanded, toggleExpanded, contentId } = useExpansion(table);
  const ordered = orderBySeverity(items);

  if (items.length === 0) return null;

  return (
    <section
      id="blocked-at-risk-block"
      tabIndex={-1}
      aria-labelledby="blocked-at-risk-heading"
      className="scroll-mt-4 rounded-[var(--radius-sm)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)]"
    >
      <HotHeader
        includesDrafts={items[0]?.includesDrafts}
        total={ordered.length}
        expanded={isExpanded}
        contentId={contentId}
        onToggle={toggleExpanded}
      />
      {isExpanded ? (
        <ExpandedIssueList contentId={contentId} items={ordered} />
      ) : (
        <IssueList contentId={contentId} items={ordered.slice(0, PREVIEW_LIMIT)} />
      )}
    </section>
  );
}
