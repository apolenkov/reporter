"use client";

import { useQuery } from "@tanstack/react-query";
import type { RetainedIncompleteRecordsOutput } from "@weeklyreport/shared";
import { Button } from "@weeklyreport/ui/components/ui/button";
import { ErrorState } from "@weeklyreport/ui/components/ui/data/states";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@weeklyreport/ui/components/ui/dialog";
import Link from "next/link";
import type { JSX } from "react";
import { toast } from "sonner";

import type { AppLocale } from "../../../../i18n/config";
import { type AppTranslator, useAppLocale, useTranslations } from "../../../../i18n/provider";
import { useQueryErrorHandler } from "../../../../shared/hooks/query/use-query-error-handler";
import { stageDisplayList } from "../../../../shared/lib/format/stage-label";
import {
  type RetainedDraftCopySource,
  writeRetainedDraftCopy,
} from "../../../../shared/lib/navigation/retained-draft-copy";
import { useTRPC } from "../../../../shared/lib/trpc/trpc-context";
import { StaleDataNotice } from "../../../../shared/ui/feedback/stale-data/stale-data-notice";
import { LEAD_REPORT_ROUTE } from "../../../../shared/ui/navigation/nav-links/nav-links";
import { retainedDraftSourceReason } from "../../model/retained-draft-source";

/** The history entry whose kept drafts the dialog reads. */
export interface RetainedDraftsSource {
  readonly reportId: string;
  readonly reportSectionId: string;
  readonly periodLabel: string;
}

interface RetainedDraftsDialogProps {
  readonly source: RetainedDraftsSource;
  readonly onClose: () => void;
}

type AvailableDrafts = Extract<RetainedIncompleteRecordsOutput, { status: "available" }>;

type DraftDetailKey = "owner" | "impact" | "mitigation" | "stages";

interface DraftText {
  readonly key: string;
  readonly kind: "Risk" | "Decision";
  readonly text: string;
  readonly details: readonly (readonly [DraftDetailKey, string])[];
  readonly copySource: RetainedDraftCopySource;
}

const present = (
  pairs: readonly (readonly [DraftDetailKey, string | null | undefined])[],
): DraftText["details"] =>
  pairs.flatMap(([label, value]) => (value ? [[label, value] as const] : []));

function toDraftTexts(drafts: AvailableDrafts, locale: AppLocale): readonly DraftText[] {
  return [
    ...drafts.risks.map((risk) => ({
      key: `risk-${risk.stableId}`,
      kind: "Risk" as const,
      copySource: {
        reportId: drafts.reportId,
        reportSectionId: drafts.reportSectionId,
        kind: "risk" as const,
        stableId: risk.stableId,
      },
      text: risk.risk,
      details: present([
        ["impact", risk.impact],
        ["mitigation", risk.mitigation],
        ["stages", stageDisplayList(risk.stageNames, locale)],
      ]),
    })),
    ...drafts.decisions.map((decision) => ({
      key: `decision-${decision.stableId}`,
      kind: "Decision" as const,
      copySource: {
        reportId: drafts.reportId,
        reportSectionId: drafts.reportSectionId,
        kind: "decision" as const,
        stableId: decision.stableId,
      },
      text: decision.text,
      details: present([
        ["owner", decision.owner],
        ["impact", decision.impact],
        ["stages", stageDisplayList(decision.stageNames, locale)],
      ]),
    })),
  ];
}

function retainedDetailLabel(label: DraftDetailKey, t: AppTranslator<"leadPeriod">): string {
  return t(`retainedDrafts.${label}`);
}

function clipboardText(draft: DraftText, t: AppTranslator<"leadPeriod">): string {
  return [
    draft.text,
    ...draft.details.map(([label, value]) => `${retainedDetailLabel(label, t)}: ${value}`),
  ]
    .join("\n")
    .trim();
}

async function copyDraft(draft: DraftText, t: AppTranslator<"leadPeriod">): Promise<void> {
  try {
    await navigator.clipboard.writeText(clipboardText(draft, t));
    toast.success(
      draft.kind === "Risk" ? t("retainedDrafts.copiedRisk") : t("retainedDrafts.copiedDecision"),
    );
  } catch {
    toast.error(t("retainedDrafts.copyFailed"));
  }
}

function DraftRow({ draft }: { readonly draft: DraftText }) {
  const t = useTranslations("leadPeriod");
  const query = new URLSearchParams();
  writeRetainedDraftCopy(query, draft.copySource);
  const kindLabel =
    draft.kind === "Risk" ? t("retainedDrafts.kindRisk") : t("retainedDrafts.kindDecision");
  const kindLower =
    draft.kind === "Risk"
      ? t("retainedDrafts.kindRiskLower")
      : t("retainedDrafts.kindDecisionLower");
  return (
    <li className="grid gap-3 border-t border-[var(--color-border-subtle)] py-3 first:border-t-0 first:pt-0">
      <div className="min-w-0">
        <p className="text-xs font-semibold text-[var(--color-muted-foreground)]">{kindLabel}</p>
        <p className="mt-0.5 text-sm break-words text-[var(--color-foreground)]">{draft.text}</p>
        {draft.details.length > 0 && (
          <dl className="mt-1.5 space-y-0.5 text-compact text-[var(--color-muted-foreground)]">
            {draft.details.map(([label, value]) => (
              <div key={label} className="flex gap-1.5">
                <dt className="shrink-0">{t(`retainedDrafts.${label}` as const)}:</dt>
                <dd className="min-w-0 break-words">{value}</dd>
              </div>
            ))}
          </dl>
        )}
      </div>
      <div className="flex flex-wrap gap-2">
        <Button asChild variant="outline">
          <Link
            href={`${LEAD_REPORT_ROUTE}?${query.toString()}`}
            aria-label={t("retainedDrafts.copyToCurrentAria", {
              kind: kindLower,
              text: draft.text,
            })}
          >
            {t("retainedDrafts.copyToCurrent")}
          </Link>
        </Button>
        <Button
          type="button"
          variant="outline"
          aria-label={t("retainedDrafts.copyTextAria", { kind: kindLower, text: draft.text })}
          onClick={() => void copyDraft(draft, t)}
        >
          {t("retainedDrafts.copyText")}
        </Button>
      </div>
    </li>
  );
}

function AvailableBody({ drafts }: { readonly drafts: AvailableDrafts }) {
  const t = useTranslations("leadPeriod");
  const locale = useAppLocale();
  return (
    <>
      <p className="text-sm text-[var(--color-foreground)]">
        {retainedDraftSourceReason(drafts.readOnlyReason, locale)}
      </p>
      <ul>
        {toDraftTexts(drafts, locale).map((draft) => (
          <DraftRow key={draft.key} draft={draft} />
        ))}
      </ul>
      <p className="text-compact text-[var(--color-muted-foreground)]">
        {t("retainedDrafts.guide")}
      </p>
    </>
  );
}

function DraftsContent({ source }: { readonly source: RetainedDraftsSource }) {
  const t = useTranslations("leadPeriod");
  const trpc = useTRPC();
  const query = useQuery(
    trpc.leadForm.retainedIncompleteRecords.queryOptions({
      reportId: source.reportId,
      reportSectionId: source.reportSectionId,
    }),
  );
  useQueryErrorHandler(query, {
    component: "RetainedDraftsDialog",
    context: { reportId: source.reportId },
    event: "lead_history.retained_drafts.load_failed",
    procedure: "leadForm.retainedIncompleteRecords",
  });

  // A failed refresh keeps what was read; only a first load shows an error in its place.
  if (query.isError && query.data === undefined) {
    return (
      <ErrorState
        title={t("retainedDrafts.loadFailed")}
        retrying={query.isFetching}
        retryLabel={query.isFetching ? t("retainedDrafts.retrying") : t("retainedDrafts.retry")}
        onRetry={() => void query.refetch().catch(() => undefined)}
      />
    );
  }
  if (!query.data) {
    return (
      <p role="status" className="text-sm text-[var(--color-muted-foreground)]">
        {t("retainedDrafts.loading")}
      </p>
    );
  }
  return (
    <>
      {query.isError && (
        <StaleDataNotice
          updatedAt={query.dataUpdatedAt}
          retrying={query.isFetching}
          onRetry={() => void query.refetch()}
        />
      )}
      {query.data.status === "unavailable" ? (
        <p className="text-sm text-[var(--color-foreground)]">{t("retainedDrafts.unavailable")}</p>
      ) : (
        <AvailableBody drafts={query.data} />
      )}
    </>
  );
}

/**
 * Private, read-only view of the unfinished risks and decisions one of the
 * author's own past sections still keeps. Copying is explicit and goes through
 * a separate create composer: opening the view never creates or changes a record.
 */
export function RetainedDraftsDialog({ source, onClose }: RetainedDraftsDialogProps): JSX.Element {
  const t = useTranslations("leadPeriod");
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("retainedDrafts.title")}</DialogTitle>
          <DialogDescription>
            {t("retainedDrafts.description", { period: source.periodLabel })}
          </DialogDescription>
        </DialogHeader>
        <DialogBody className="space-y-4">
          <DraftsContent source={source} />
        </DialogBody>
        <DialogFooter>
          <Button asChild>
            <Link href={LEAD_REPORT_ROUTE}>{t("retainedDrafts.openCurrent")}</Link>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
