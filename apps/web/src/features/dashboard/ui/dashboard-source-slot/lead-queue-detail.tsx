import type { JSX } from "react";

import { useAppLocale, useTranslations } from "../../../../i18n/provider";
import { useOrganizationTimeZone } from "../../../../shared/lib/auth/session-provider";
import {
  formatRelativePast,
  type RelativePastOptions,
} from "../../../../shared/lib/format/format-date";
import { UnbackedMarkNote } from "../../../../shared/ui/feedback/slide-status-badge";
import { WholeWords } from "../../../../shared/ui/layout/whole-words";
import type { LeadInfo } from "../../model/dashboard";
import { LeadSecondaryActions } from "./lead-queue-actions";

const COUNT_FIELDS = [
  { key: "queue.fields.products", get: (lead: LeadInfo) => lead.productCount ?? 0 },
  { key: "queue.fields.current", get: (lead: LeadInfo) => lead.currentItemCount ?? 0 },
  { key: "queue.fields.next", get: (lead: LeadInfo) => lead.nextItemCount ?? 0 },
  { key: "queue.fields.risks", get: (lead: LeadInfo) => lead.riskCount ?? 0 },
  { key: "queue.fields.decisions", get: (lead: LeadInfo) => lead.decisionCount ?? 0 },
  { key: "queue.fields.priorities", get: (lead: LeadInfo) => lead.priorityCount ?? 0 },
  { key: "queue.fields.activities", get: (lead: LeadInfo) => lead.activityCount ?? 0 },
] as const;

function relativeTime(value: Date | null, emptyLabel: string, clock: RelativePastOptions): string {
  return value ? formatRelativePast(value, clock) : emptyLabel;
}

function LeadCountGrid({ lead }: { readonly lead: LeadInfo }) {
  const t = useTranslations("headDashboard");
  return (
    <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
      {COUNT_FIELDS.map((field) => (
        <div
          key={field.key}
          className="rounded-[var(--radius-sm)] bg-[var(--color-surface-muted)] p-2"
        >
          <dt className="text-xs font-semibold text-[var(--color-muted-foreground)]">
            {t(field.key)}
          </dt>
          <dd className="mt-1 text-sm font-semibold text-[var(--color-foreground)]">
            {field.get(lead)}
          </dd>
        </div>
      ))}
    </dl>
  );
}

function useLeadFacts(lead: LeadInfo, now: Date) {
  const locale = useAppLocale();
  const t = useTranslations("headDashboard");
  const timeZone = useOrganizationTimeZone();
  const clock = { now, timeZone, locale, variant: "activity" } as const;
  const facts = [
    [
      "lastEdit",
      t("queue.facts.lastEdit"),
      relativeTime(lead.lastEditAt, t("queue.noEditsYet"), clock),
    ],
    [
      "submitted",
      t("queue.facts.submitted"),
      relativeTime(lead.submittedAt, t("queue.notSubmitted"), clock),
    ],
    [
      "review",
      t("queue.facts.review"),
      t("queue.facts.reviewValue", {
        reviewLabel: lead.reviewLabel,
        count: lead.reviews.length,
      }),
    ],
  ] as const;
  return facts;
}

function LeadQueueFacts({ lead, now }: { readonly lead: LeadInfo; readonly now: Date }) {
  const facts = useLeadFacts(lead, now);
  return (
    <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-3">
      {facts.map(([key, label, value]) => (
        <div key={key}>
          <dt className="text-xs text-[var(--color-muted-foreground)]">{label}</dt>
          <dd className="font-medium text-[var(--color-foreground)]">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

function MarkedProductList({ products }: { readonly products: LeadInfo["markedProducts"] }) {
  const tc = useTranslations("common");
  const t = useTranslations("headDashboard");
  if (products.length === 0) return null;
  return (
    <ul
      aria-label={tc("statuses.markedCount", { count: products.length })}
      className="mt-4 grid gap-2 text-sm sm:grid-cols-2"
    >
      {products.map(({ id, name, mark }) => (
        <li key={id} className="min-w-0">
          <span className="block break-words font-medium text-[var(--color-foreground)]">
            <WholeWords text={name} />
          </span>
          {mark === "yellow" ? (
            <span className="block break-words text-xs font-medium text-[var(--color-foreground)]">
              {t("hot.missingReason")}
            </span>
          ) : (
            <UnbackedMarkNote mark={mark} />
          )}
        </li>
      ))}
    </ul>
  );
}

export function LeadQueueDetail({
  lead,
  reportId,
  detailId,
  onMutated,
  now = new Date(),
}: {
  readonly lead: LeadInfo;
  readonly reportId: string;
  readonly detailId: string;
  readonly onMutated: () => void;
  readonly now?: Date | undefined;
}): JSX.Element {
  return (
    <div id={detailId} className="border-t border-[var(--color-border-subtle)] py-4">
      <LeadCountGrid lead={lead} />
      <LeadQueueFacts lead={lead} now={now} />
      <MarkedProductList products={lead.markedProducts} />

      <div className="mt-4">
        <LeadSecondaryActions lead={lead} reportId={reportId} onMutated={onMutated} />
      </div>
    </div>
  );
}
