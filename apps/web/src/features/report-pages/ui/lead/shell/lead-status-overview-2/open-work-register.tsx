import { Button } from "@weeklyreport/ui/components/ui/button";
import { ErrorState } from "@weeklyreport/ui/components/ui/data/states";
import type { JSX } from "react";

import { type AppTranslator, useTranslations } from "../../../../../../i18n/provider";
import { shortItemLabel } from "../../../../../../shared/lib/format/short-label";
import type { OpenWorkRegisterQuery } from "../use-open-work-register/use-open-work-register";
import type { OpenWorkRegisterItem } from "./open-work-register-model";

const ACTION_BUTTON =
  "min-h-[var(--touch-target-min)] rounded-[var(--radius-sm)] px-3 text-sm font-semibold text-[var(--color-primary)] hover:bg-[var(--color-surface-hover)] disabled:cursor-not-allowed disabled:text-[var(--color-muted-foreground)] disabled:hover:bg-transparent";

function sourceLabel(item: OpenWorkRegisterItem, t: AppTranslator<"leadRecords">): string {
  return item.occurrence.source === "published"
    ? t("overview.openWork.published")
    : t("overview.openWork.submitted");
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

function OpenWorkReason({ item }: { readonly item: OpenWorkRegisterItem }) {
  const t = useTranslations("leadRecords");
  const historical = item.occurrence.item;
  if (historical.resolution != null) {
    return (
      <p className="break-words text-compact text-[var(--color-muted-foreground)]">
        {t("overview.openWork.cancellationReason", { reason: historical.resolution.reason })}
      </p>
    );
  }
  if (item.automaticPauseReason != null) {
    return (
      <p className="break-words text-compact text-[var(--color-muted-foreground)]">
        {t("overview.openWork.pauseReason", { reason: item.automaticPauseReason })}
      </p>
    );
  }
  if (historical.workflowStatus === "paused") {
    return (
      <p className="break-words text-compact text-[var(--color-muted-foreground)]">
        {t("overview.openWork.pauseReason", { reason: historical.pausedReason ?? "" })}
      </p>
    );
  }
  if (historical.workflowStatus === "postponed") {
    return (
      <p className="text-compact text-[var(--color-muted-foreground)]">
        {t("overview.openWork.deferralReasonMissing")}
      </p>
    );
  }
  return null;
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

const SUMMARY =
  "min-h-[var(--touch-target-min)] cursor-pointer rounded-[var(--radius-sm)] py-2 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)]";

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
    <details className="border-t border-[var(--color-border-subtle)] pt-2">
      <summary className={`${SUMMARY} text-[var(--color-primary)]`}>
        {t("overview.openWork.completedAndCancelled", { count: items.length })}
      </summary>
      <TerminalWorkBody items={items} disabled={disabled} onOpen={onOpen} />
    </details>
  );
}

function OpenWorkRow({
  item,
  disabled,
  onOpen,
}: {
  readonly item: OpenWorkRegisterItem;
  readonly disabled: boolean;
  readonly onOpen: (item: OpenWorkRegisterItem) => void;
}) {
  const t = useTranslations("leadRecords");
  const historical = item.occurrence.item;
  const parent = item.occurrence.parent;
  return (
    <li className="min-w-0 rounded-[var(--radius-sm)] border border-[var(--color-border-subtle)] p-3">
      {/* R56: identical item texts recur across periods; the period in the
          title is the only thing that tells the occurrences apart. */}
      <p className="break-words text-sm font-semibold">
        {historical.text}{" "}
        <span className="font-normal text-[var(--color-muted-foreground)]">
          · {item.periodLabel}
        </span>
      </p>
      <p className="break-words text-xs text-[var(--color-muted-foreground)]">
        {parent.name ??
          (parent.kind === "product"
            ? t("overview.openWork.product")
            : t("overview.openWork.activity"))}
        {" · "}
        {progressLabel(item, t)} · {sourceLabel(item, t)} · {item.periodLabel}
      </p>
      {historical.nextStepText ? (
        <p className="break-words text-compact text-[var(--color-muted-foreground)]">
          {t("overview.openWork.lastNextStep", { text: historical.nextStepText })}
        </p>
      ) : null}
      <OpenWorkReason item={item} />
      <Button
        variant="bare"
        type="button"
        disabled={disabled}
        aria-label={`${item.action.label}: ${shortItemLabel(historical.text)}, ${item.periodLabel}`}
        data-overview-focus={`open-work:${historical.stableId}`}
        className={ACTION_BUTTON}
        onClick={() => onOpen(item)}
      >
        {item.action.label}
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

export function OpenWorkRegister({
  query,
  actionsDisabled,
  disabledReason,
  onOpen,
}: {
  readonly query: OpenWorkRegisterQuery;
  readonly actionsDisabled: boolean;
  readonly disabledReason: string | null;
  readonly onOpen: (item: OpenWorkRegisterItem) => void;
}): JSX.Element | null {
  const t = useTranslations("leadRecords");
  const openCount = query.openItems.length;
  const hasItems = openCount + query.terminalItems.length > 0;
  if (!hasItems && !query.error) return null;
  return (
    <section
      aria-label={t("overview.openWork.sectionLabel")}
      aria-busy={query.isLoading}
      className="card-surface px-4"
    >
      {query.error ? (
        <ErrorState
          size="compact"
          className="border-0 px-0"
          title={query.error}
          retryLabel={t("overview.openWork.retry")}
          onRetry={query.retry}
        />
      ) : null}
      {hasItems ? (
        <details>
          <summary className={`${SUMMARY} text-[var(--color-foreground)]`}>
            {summaryLabel(query, t)}
          </summary>
          <div className="space-y-3 pb-4">
            <RegisterBody query={query} disabled={actionsDisabled} onOpen={onOpen} />
          </div>
        </details>
      ) : null}
      {hasItems && disabledReason ? (
        <p role="status" className="pb-3 text-sm text-[var(--color-muted-foreground)]">
          {disabledReason}
        </p>
      ) : null}
    </section>
  );
}
