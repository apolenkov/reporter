import { Button } from "@weeklyreport/ui/components/ui/button";
import { ChevronDown } from "lucide-react";
import { type JSX, useContext } from "react";

import { type AppTranslator, useTranslations } from "../../../../../../../i18n/provider";
import { shortItemLabel } from "../../../../../../../shared/lib/format/short-label";
import { PageStaleContext } from "../../../../../../../shared/ui/feedback/stale-data/page-stale";
import type { OpenWorkRegisterQuery } from "../../use-open-work-register/use-open-work-register";
import type { OpenWorkRegisterItem } from "./open-work-register-model";
import { OpenWorkStatus } from "./open-work-status";

const ACTION_BUTTON =
  "min-h-[var(--touch-target-min)] rounded-[var(--radius-sm)] px-3 text-sm font-semibold text-[var(--color-primary)] hover:bg-[var(--color-surface-hover)] disabled:cursor-not-allowed disabled:text-[var(--color-muted-foreground)] disabled:hover:bg-transparent";
const REASON_CLASS = "break-words text-compact text-[var(--color-muted-foreground)]";
const PLAIN_REASON_CLASS = "text-compact text-[var(--color-muted-foreground)]";

function sourceLabel(item: OpenWorkRegisterItem, t: AppTranslator<"leadRecords">): string {
  if (item.occurrence.source === "published") return t("overview.openWork.published");
  return t("overview.openWork.submitted");
}

function progressLabel(item: OpenWorkRegisterItem, t: AppTranslator<"leadRecords">): string {
  if (item.occurrence.item.resolution != null) return t("overview.openWork.cancelled");
  if (item.automaticPauseReason != null) return t("overview.openWork.paused");
  switch (item.occurrence.item.workflowStatus) {
    case "paused":
      return t("overview.openWork.paused");
    case "postponed":
      return t("overview.openWork.postponed");
    case "planned":
      return t("overview.openWork.planned");
    case "in_progress":
      return t("overview.openWork.inProgress");
    case "done":
      return t("overview.openWork.done");
  }
}

function openWorkReason(item: OpenWorkRegisterItem, t: AppTranslator<"leadRecords">) {
  const historical = item.occurrence.item;
  if (historical.resolution != null) {
    return {
      className: REASON_CLASS,
      text: t("overview.openWork.cancellationReason", { reason: historical.resolution.reason }),
    };
  }
  if (item.automaticPauseReason != null) {
    return {
      className: REASON_CLASS,
      text: t("overview.openWork.pauseReason", { reason: item.automaticPauseReason }),
    };
  }
  if (historical.workflowStatus === "paused") {
    return {
      className: REASON_CLASS,
      text: t("overview.openWork.pauseReason", { reason: historical.pausedReason ?? "" }),
    };
  }
  if (historical.workflowStatus === "postponed") {
    return {
      className: PLAIN_REASON_CLASS,
      text: t("overview.openWork.deferralReasonMissing"),
    };
  }
  return null;
}

function OpenWorkReason({ item }: { readonly item: OpenWorkRegisterItem }) {
  const t = useTranslations("leadRecords");
  const reason = openWorkReason(item, t);
  if (reason === null) return null;
  return <p className={reason.className}>{reason.text}</p>;
}

function OpenWorkList({
  items,
  disabled,
  onOpen,
}: {
  readonly items: readonly OpenWorkRegisterItem[];
  readonly disabled: boolean;
  readonly onOpen: (item: OpenWorkRegisterItem) => void;
}) {
  return (
    <ul className="grid min-w-0 gap-3 md:grid-cols-2">
      {items.map((item) => (
        <OpenWorkRow key={item.key} item={item} disabled={disabled} onOpen={onOpen} />
      ))}
    </ul>
  );
}

const FOLD = "[&[open]>summary>span>svg]:rotate-0";

function WorkSummary({ label }: { readonly label: string }) {
  return (
    <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 rounded-[var(--radius-sm)] py-2 text-sm font-semibold text-[var(--color-foreground)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
      {label}
      <span className="inline-flex w-11 shrink-0 justify-center text-muted-foreground">
        <ChevronDown aria-hidden="true" className="-rotate-90" />
      </span>
    </summary>
  );
}

function TerminalWorkBody({
  items,
  disabled,
  onOpen,
}: {
  readonly items: readonly OpenWorkRegisterItem[];
  readonly disabled: boolean;
  readonly onOpen: (item: OpenWorkRegisterItem) => void;
}) {
  const t = useTranslations("leadRecords");
  return (
    <>
      <p className="mb-3 text-sm text-[var(--color-muted-foreground)]">
        {t("overview.openWork.reopeningNote")}
      </p>
      <OpenWorkList items={items} disabled={disabled} onOpen={onOpen} />
    </>
  );
}

function TerminalWorkHistory({
  items,
  disabled,
  onOpen,
}: {
  readonly items: readonly OpenWorkRegisterItem[];
  readonly disabled: boolean;
  readonly onOpen: (item: OpenWorkRegisterItem) => void;
}) {
  const t = useTranslations("leadRecords");
  if (items.length === 0) return null;
  return (
    <details className={`${FOLD} border-t border-[var(--color-border-subtle)] pt-2`}>
      <WorkSummary label={t("overview.openWork.completedAndCancelled", { count: items.length })} />
      <TerminalWorkBody items={items} disabled={disabled} onOpen={onOpen} />
    </details>
  );
}

interface OpenWorkRowHeadingProps {
  readonly item: OpenWorkRegisterItem;
  readonly t: AppTranslator<"leadRecords">;
}

function OpenWorkRowHeading(props: OpenWorkRowHeadingProps) {
  const historical = props.item.occurrence.item;
  const parent = props.item.occurrence.parent;
  return (
    <>
      <p className="break-words text-sm font-semibold">
        {historical.text}{" "}
        <span className="whitespace-nowrap font-normal text-[var(--color-muted-foreground)]">
          · {props.item.periodLabel}
        </span>
      </p>
      {/* Each separator travels with the fact after it, never dangling alone. */}
      <p className="break-words text-xs text-[var(--color-muted-foreground)]">
        {parent.name ??
          (parent.kind === "product"
            ? props.t("overview.openWork.product")
            : props.t("overview.openWork.activity"))}{" "}
        <span className="whitespace-nowrap">· {progressLabel(props.item, props.t)}</span>{" "}
        <span className="whitespace-nowrap">· {sourceLabel(props.item, props.t)}</span>{" "}
        <span className="whitespace-nowrap">· {props.item.periodLabel}</span>
      </p>
    </>
  );
}

interface OpenWorkRowProps {
  readonly item: OpenWorkRegisterItem;
  readonly disabled: boolean;
  readonly onOpen: (item: OpenWorkRegisterItem) => void;
}

// R56: identical item texts recur across periods; the period in the
// title is the only thing that tells the occurrences apart.
function OpenWorkRow(props: OpenWorkRowProps) {
  const t = useTranslations("leadRecords");
  const historical = props.item.occurrence.item;
  return (
    <li className="min-w-0 rounded-[var(--radius-sm)] border border-[var(--color-border-subtle)] p-3">
      <OpenWorkRowHeading item={props.item} t={t} />
      {historical.nextStepText ? (
        <p className="break-words text-compact text-[var(--color-muted-foreground)]">
          {t("overview.openWork.lastNextStep", { text: historical.nextStepText })}
        </p>
      ) : null}
      <OpenWorkReason item={props.item} />
      <Button
        variant="bare"
        type="button"
        disabled={props.disabled}
        aria-label={`${props.item.action.label}: ${shortItemLabel(historical.text)}, ${props.item.periodLabel}`}
        data-overview-focus={`open-work:${historical.stableId}`}
        className={ACTION_BUTTON}
        onClick={() => {
          props.onOpen(props.item);
        }}
      >
        {props.item.action.label}
      </Button>
    </li>
  );
}

function summaryLabel(query: OpenWorkRegisterQuery, t: AppTranslator<"leadRecords">): string {
  const open = query.openItems.length;
  if (open === 0) {
    return t("overview.openWork.completedAndCancelled", { count: query.terminalItems.length });
  }
  return t("overview.openWork.earlierOpen", { count: open });
}

function RegisterBody({
  query,
  disabled,
  onOpen,
}: {
  readonly query: OpenWorkRegisterQuery;
  readonly disabled: boolean;
  readonly onOpen: (item: OpenWorkRegisterItem) => void;
}) {
  const t = useTranslations("leadRecords");
  if (query.openItems.length === 0) {
    return <TerminalWorkBody items={query.terminalItems} disabled={disabled} onOpen={onOpen} />;
  }
  return (
    <>
      <p className="text-sm text-[var(--color-muted-foreground)]">
        {t("overview.openWork.resumeBody")}
      </p>
      <OpenWorkList items={query.openItems} disabled={disabled} onOpen={onOpen} />
      <TerminalWorkHistory items={query.terminalItems} disabled={disabled} onOpen={onOpen} />
    </>
  );
}

interface OpenWorkDetailsProps {
  readonly query: OpenWorkRegisterQuery;
  readonly disabled: boolean;
  readonly onOpen: (item: OpenWorkRegisterItem) => void;
  readonly summary: string;
}

function OpenWorkDetails(props: OpenWorkDetailsProps) {
  return (
    <details className={FOLD}>
      <WorkSummary label={props.summary} />
      <div className="space-y-3 pb-4">
        <RegisterBody query={props.query} disabled={props.disabled} onOpen={props.onOpen} />
      </div>
    </details>
  );
}

function OpenWorkDisabledNote({ reason }: { readonly reason: string | null }) {
  if (!reason) return null;
  return (
    <p role="status" className="pb-3 text-sm text-[var(--color-muted-foreground)]">
      {reason}
    </p>
  );
}

interface OpenWorkRegisterProps {
  readonly query: OpenWorkRegisterQuery;
  readonly actionsDisabled: boolean;
  readonly disabledReason: string | null;
  readonly onOpen: (item: OpenWorkRegisterItem) => void;
}

function hasRegisterContent(query: OpenWorkRegisterQuery, showsStaleLine: boolean) {
  const items = query.openItems.length + query.terminalItems.length;
  return items > 0 || Boolean(query.error) || showsStaleLine || query.isLoading;
}

// Most reports have no earlier work: until the read answers, the check is only
// announced, so no card flashes and pushes the page down.
function isFirstCheck(query: OpenWorkRegisterQuery) {
  const items = query.openItems.length + query.terminalItems.length;
  return query.isLoading && items === 0 && !query.error && query.stale === undefined;
}

function OpenWorkChecking() {
  const t = useTranslations("leadRecords");
  return (
    <p role="status" className="sr-only">
      {t("overview.openWork.loading")}
    </p>
  );
}

export function OpenWorkRegister(props: OpenWorkRegisterProps): JSX.Element | null {
  const t = useTranslations("leadRecords");
  // A failed refresh of a loaded empty register still has something to say: its own line,
  // unless the page's notice already speaks for it.
  const quiet = useContext(PageStaleContext);
  const hasItems = props.query.openItems.length + props.query.terminalItems.length > 0;
  if (!hasRegisterContent(props.query, props.query.stale !== undefined && !quiet)) return null;
  if (isFirstCheck(props.query)) return <OpenWorkChecking />;
  return (
    <section
      aria-label={t("overview.openWork.sectionLabel")}
      aria-busy={props.query.isLoading}
      className="rounded-lg border border-[var(--color-border-subtle)] bg-card px-4"
    >
      <OpenWorkStatus query={props.query} quiet={quiet} />
      {hasItems ? (
        <OpenWorkDetails
          query={props.query}
          disabled={props.actionsDisabled}
          onOpen={props.onOpen}
          summary={summaryLabel(props.query, t)}
        />
      ) : null}
      <OpenWorkDisabledNote reason={hasItems ? props.disabledReason : null} />
    </section>
  );
}
