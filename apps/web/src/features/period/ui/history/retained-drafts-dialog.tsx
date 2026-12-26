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

import { useAppLocale, useTranslations } from "../../../../i18n/provider";
import { useQueryErrorHandler } from "../../../../shared/hooks/query/use-query-error-handler";
import { writeRetainedDraftCopy } from "../../../../shared/lib/navigation/retained-draft-copy";
import { useTRPC } from "../../../../shared/lib/trpc/trpc-context";
import { StaleDataNotice } from "../../../../shared/ui/feedback/stale-data/stale-data-notice";
import { LEAD_REPORT_ROUTE } from "../../../../shared/ui/navigation/nav-links/nav-links";
import { retainedDraftSourceReason } from "../../model/retained-draft-source";
import {
  type AvailableDrafts,
  copyDraft,
  type DraftText,
  toDraftTexts,
} from "./retained-draft-texts";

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

function DraftDetails({ details }: { readonly details: DraftText["details"] }) {
  const t = useTranslations("leadPeriod");
  return (
    <dl className="mt-4 space-y-2 text-compact text-[var(--color-muted-foreground)]">
      {details.map(([label, value]) => (
        <div key={label} className="flex gap-2">
          <dt className="shrink-0">{t(`retainedDrafts.${label}` as const)}:</dt>
          <dd className="min-w-0 break-words">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

interface DraftActionProps {
  readonly draft: DraftText;
  readonly kindLower: string;
}

function CopyToCurrentButton({ draft, kindLower }: DraftActionProps) {
  const t = useTranslations("leadPeriod");
  const query = new URLSearchParams();
  writeRetainedDraftCopy(query, draft.copySource);
  return (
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
  );
}

function CopyTextButton({ draft, kindLower }: DraftActionProps) {
  const t = useTranslations("leadPeriod");
  return (
    <Button
      type="button"
      variant="outline"
      aria-label={t("retainedDrafts.copyTextAria", { kind: kindLower, text: draft.text })}
      onClick={() => void copyDraft(draft, t)}
    >
      {t("retainedDrafts.copyText")}
    </Button>
  );
}

function DraftRow({ draft }: { readonly draft: DraftText }) {
  const t = useTranslations("leadPeriod");
  const kindLabel =
    draft.kind === "Risk" ? t("retainedDrafts.kindRisk") : t("retainedDrafts.kindDecision");
  const kindLower =
    draft.kind === "Risk"
      ? t("retainedDrafts.kindRiskLower")
      : t("retainedDrafts.kindDecisionLower");
  return (
    <li
      data-slot="retained-draft"
      className="grid gap-4 border-t border-[var(--color-border-subtle)] py-3 first:border-t-0 first:pt-0"
    >
      <div className="min-w-0">
        <p className="text-xs font-semibold text-[var(--color-muted-foreground)]">{kindLabel}</p>
        <p className="mt-2 text-sm break-words text-[var(--color-foreground)]">{draft.text}</p>
        {draft.details.length > 0 && <DraftDetails details={draft.details} />}
      </div>
      <div className="flex flex-wrap gap-2">
        <CopyToCurrentButton draft={draft} kindLower={kindLower} />
        <CopyTextButton draft={draft} kindLower={kindLower} />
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

function useRetainedDraftsQuery(source: RetainedDraftsSource) {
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
  return query;
}

function DraftsLoadError({
  retrying,
  onRetry,
}: {
  readonly retrying: boolean;
  readonly onRetry: () => void;
}) {
  const t = useTranslations("leadPeriod");
  return (
    <ErrorState
      title={t("retainedDrafts.loadFailed")}
      retrying={retrying}
      retryLabel={retrying ? t("retainedDrafts.retrying") : t("retainedDrafts.retry")}
      onRetry={onRetry}
    />
  );
}

function DraftsData({ data }: { readonly data: RetainedIncompleteRecordsOutput }) {
  const t = useTranslations("leadPeriod");
  return data.status === "unavailable" ? (
    <p className="text-sm text-[var(--color-foreground)]">{t("retainedDrafts.unavailable")}</p>
  ) : (
    <AvailableBody drafts={data} />
  );
}

function DraftsLoading() {
  const t = useTranslations("leadPeriod");
  return (
    <p role="status" className="text-sm text-[var(--color-muted-foreground)]">
      {t("retainedDrafts.loading")}
    </p>
  );
}

function DraftsContent({ source }: { readonly source: RetainedDraftsSource }) {
  const query = useRetainedDraftsQuery(source);

  // A failed refresh keeps what was read; only a first load shows an error in its place.
  if (query.isError && query.data === undefined) {
    return (
      <DraftsLoadError
        retrying={query.isFetching}
        onRetry={() => void query.refetch().catch(() => undefined)}
      />
    );
  }
  if (!query.data) return <DraftsLoading />;
  return (
    <>
      {query.isError && (
        <StaleDataNotice
          updatedAt={query.dataUpdatedAt}
          retrying={query.isFetching}
          onRetry={() => void query.refetch()}
        />
      )}
      <DraftsData data={query.data} />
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
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) {
          onClose();
        }
      }}
    >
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
