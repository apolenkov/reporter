import type { JSX } from "react";

import { shortItemLabel } from "../../../../../../shared/lib/format/short-label";
import type { OpenWorkRegisterQuery } from "../use-open-work-register/use-open-work-register";
import type { OpenWorkRegisterItem } from "./open-work-register-model";

const ACTION_BUTTON =
  "min-h-[var(--touch-target-min)] rounded-[var(--radius-sm)] px-3 text-sm font-semibold text-[var(--color-primary)] hover:bg-[var(--color-surface-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)] disabled:cursor-not-allowed disabled:text-[var(--color-muted-foreground)] disabled:hover:bg-transparent";

function sourceLabel(item: OpenWorkRegisterItem): string {
  return item.occurrence.source === "published" ? "Published" : "Submitted";
}

function progressLabel(item: OpenWorkRegisterItem): string {
  if (item.occurrence.item.resolution != null) return "Cancelled";
  if (item.automaticPauseReason != null) return "Paused";
  switch (item.occurrence.item.workflowStatus) {
    case "paused":
      return "Paused";
    case "postponed":
      return "Postponed";
    case "planned":
      return "Planned";
    case "in_progress":
      return "In progress";
    case "done":
      return "Done";
  }
}

function OpenWorkReason({ item }: { readonly item: OpenWorkRegisterItem }) {
  const historical = item.occurrence.item;
  if (historical.resolution != null) {
    return (
      <p className="break-words text-xs text-[var(--color-muted-foreground)]">
        Cancellation reason: {historical.resolution.reason}
      </p>
    );
  }
  if (item.automaticPauseReason != null) {
    return (
      <p className="break-words text-xs text-[var(--color-muted-foreground)]">
        Pause reason: {item.automaticPauseReason}
      </p>
    );
  }
  if (historical.workflowStatus === "paused") {
    return (
      <p className="break-words text-xs text-[var(--color-muted-foreground)]">
        Pause reason: {historical.pausedReason}
      </p>
    );
  }
  if (historical.workflowStatus === "postponed") {
    return (
      <p className="text-xs text-[var(--color-muted-foreground)]">
        Deferral reason was not recorded.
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
  return (
    <>
      <p className="mb-3 text-sm text-[var(--color-muted-foreground)]">
        Reopening creates a new occurrence in this report. Historical reports remain unchanged.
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
  if (items.length === 0) return null;
  return (
    <details className="border-t border-[var(--color-border-subtle)] pt-2">
      <summary className={`${SUMMARY} text-[var(--color-primary)]`}>
        Completed and cancelled work ({items.length})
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
        {parent.name ?? (parent.kind === "product" ? "Product" : "Activity")}
        {" · "}
        {progressLabel(item)} · {sourceLabel(item)} · {item.periodLabel}
      </p>
      {historical.nextStepText ? (
        <p className="break-words text-xs text-[var(--color-muted-foreground)]">
          Last confirmed next step: {historical.nextStepText}
        </p>
      ) : null}
      <OpenWorkReason item={item} />
      <button
        type="button"
        disabled={disabled}
        aria-label={`${item.action.label}: ${shortItemLabel(historical.text)}, ${item.periodLabel}`}
        data-overview-focus={`open-work:${historical.stableId}`}
        className={ACTION_BUTTON}
        onClick={() => onOpen(item)}
      >
        {item.action.label}
      </button>
    </li>
  );
}

function summaryLabel(query: OpenWorkRegisterQuery): string {
  const open = query.openItems.length;
  if (open === 0) {
    return `Completed and cancelled work (${query.terminalItems.length})`;
  }
  return `${open} earlier open ${open === 1 ? "item" : "items"}`;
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
  if (query.openItems.length === 0) {
    return <TerminalWorkBody items={query.terminalItems} disabled={disabled} onOpen={onOpen} />;
  }
  return (
    <>
      <p className="text-sm text-[var(--color-muted-foreground)]">
        Resume or replan work without changing its published history.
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
  const openCount = query.openItems.length;
  const hasItems = openCount + query.terminalItems.length > 0;
  if (!hasItems && !query.error) return null;
  return (
    <section
      aria-label="Open work from earlier periods"
      aria-busy={query.isLoading}
      className="card-surface px-4"
    >
      {query.error ? (
        <div role="alert" className="space-y-2 py-3 text-sm">
          <p>{query.error}</p>
          <button type="button" className={ACTION_BUTTON} onClick={query.retry}>
            Retry open work
          </button>
        </div>
      ) : null}
      {hasItems ? (
        <details>
          <summary className={`${SUMMARY} text-[var(--color-foreground)]`}>
            {summaryLabel(query)}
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
