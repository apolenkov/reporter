import { formatOrganizationMomentWithYear, isReopenAutoCloseNote } from "@weeklyreport/shared";
import { Badge } from "@weeklyreport/ui/components/ui/badge";
import { Button } from "@weeklyreport/ui/components/ui/button";
import { type JSX, type Ref, useEffect, useRef } from "react";

import { type AppTranslator, useAppLocale, useTranslations } from "../../../i18n/provider";
import {
  formatPeriodRangeWithYear,
  formatWeekLabel,
  joinPeriodLabel,
} from "../../../shared/lib/format/format-date";
import {
  type ReopenDecision,
  ReopenRespondForm,
} from "../../../shared/ui/forms/reopen-respond-form";

type ReopenStatus = "pending" | "approved" | "rejected";

export interface ReopenRequest {
  readonly id: string;
  readonly status: ReopenStatus;
  readonly reason: string | null;
  readonly reviewNote: string | null;
  readonly createdAt: string;
  readonly reviewedAt: string | null;
  readonly reviewedBy: { readonly name: string } | null;
  readonly requestedBy: { readonly name: string; readonly email: string };
  readonly report: {
    readonly periodStart: string;
    readonly periodEnd: string;
    readonly weekLabel: string | null;
  };
}

// The system closes superseded requests as `rejected` with a shared auto-close
// note (openspec/specs/reopen-requests); the reviewer FK cannot mark it because
// deleting a user nulls it.
function isSystemClosed(r: ReopenRequest): boolean {
  return r.status === "rejected" && isReopenAutoCloseNote(r.reviewNote);
}

const NEUTRAL_PALETTE = "bg-[var(--color-surface-hover)] text-[var(--color-muted-foreground)]";

const STATUS_PALETTE: Record<ReopenRequest["status"], string> = {
  pending: "bg-[var(--color-status-at-risk-bg)] text-[var(--color-status-at-risk-fg)]",
  approved: "bg-[var(--color-success)] text-[var(--color-brand-accent)]",
  rejected: NEUTRAL_PALETTE,
};

function formatPeriod(
  periodStart: string,
  periodEnd: string,
  label: string | null,
  locale: "en" | "ru",
): string {
  const weekLabel = locale === "ru" ? formatWeekLabel(periodStart, locale) : label;
  return joinPeriodLabel(
    weekLabel,
    formatPeriodRangeWithYear(periodStart, periodEnd, locale),
    locale,
  );
}

const REOPEN_STATUS_KEYS = {
  pending: "review.reopen.statusPending",
  approved: "review.reopen.statusApproved",
  rejected: "review.reopen.statusRejected",
} as const;

function reopenStatusLabel(
  request: ReopenRequest,
  systemClosed: boolean,
  t: AppTranslator<"leadRecords">,
): string {
  if (systemClosed) return t("review.reopen.autoClosed");
  return t(REOPEN_STATUS_KEYS[request.status]);
}

function ReopenRequestMeta({
  request: r,
  timeZone,
}: {
  readonly request: ReopenRequest;
  readonly timeZone: string;
}) {
  const t = useTranslations("leadRecords");
  const locale = useAppLocale();
  const systemClosed = isSystemClosed(r);
  const statusLabel = reopenStatusLabel(r, systemClosed, t);
  return (
    <div className="space-y-1">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-base font-semibold text-[var(--color-foreground)]">
          {r.requestedBy.name}
        </span>
        <span className="min-w-0 text-xs text-[var(--color-muted-foreground)] [overflow-wrap:anywhere]">
          {r.requestedBy.email}
        </span>
        <Badge
          tone="plain"
          className={`px-2 font-bold uppercase tracking-wide ${systemClosed ? NEUTRAL_PALETTE : STATUS_PALETTE[r.status]}`}
        >
          {statusLabel}
        </Badge>
      </div>
      <div className="text-xs text-[var(--color-muted-foreground)]">
        {formatPeriod(r.report.periodStart, r.report.periodEnd, r.report.weekLabel, locale)}
        {t("review.reopen.requestedSuffix")}
        {formatOrganizationMomentWithYear(new Date(r.createdAt), timeZone, locale)}
      </div>
    </div>
  );
}

function ReopenRequestNotes({
  request: r,
  timeZone,
}: {
  readonly request: ReopenRequest;
  readonly timeZone: string;
}) {
  const t = useTranslations("leadRecords");
  const locale = useAppLocale();
  return (
    <>
      {r.reason && (
        <div className="mt-3 rounded-[var(--radius)] bg-[var(--color-surface-hover)] p-3 text-sm text-[var(--color-foreground)]">
          <div className="text-xs font-semibold uppercase tracking-wide text-[var(--color-muted-foreground)]">
            {t("review.reopen.reason")}
          </div>
          <div className="mt-1 whitespace-pre-wrap [overflow-wrap:anywhere] hyphens-auto">
            {r.reason}
          </div>
        </div>
      )}

      {r.status !== "pending" && r.reviewNote && (
        <div className="mt-3 rounded-[var(--radius)] border border-[var(--color-border)] p-3 text-sm">
          <div className="text-xs font-semibold uppercase tracking-wide text-[var(--color-muted-foreground)]">
            {isSystemClosed(r) ? t("review.reopen.systemNote") : t("review.reopen.headComment")}
          </div>
          <div className="mt-1 whitespace-pre-wrap [overflow-wrap:anywhere] hyphens-auto">
            {r.reviewNote}
          </div>
          {r.reviewedBy && r.reviewedAt && (
            <div className="mt-2 text-xs text-[var(--color-muted-foreground)]">
              {r.reviewedBy.name} ·{" "}
              {formatOrganizationMomentWithYear(new Date(r.reviewedAt), timeZone, locale)}
            </div>
          )}
        </div>
      )}
    </>
  );
}

function RespondButton({
  onStartRespond,
  isSaving,
  buttonRef,
}: {
  readonly onStartRespond: () => void;
  readonly isSaving: boolean;
  readonly buttonRef: Ref<HTMLButtonElement>;
}) {
  const t = useTranslations("leadRecords");
  return (
    <Button
      ref={buttonRef}
      type="button"
      variant="outline"
      size="sm"
      className="w-full md:w-auto"
      disabled={isSaving}
      onClick={onStartRespond}
    >
      {t("review.reopen.respond")}
    </Button>
  );
}

export function ReopenRequestCard({
  request: r,
  timeZone,
  isResponding,
  note,
  isSaving,
  pendingDecision,
  onStartRespond,
  onCancelRespond,
  onNoteChange,
  onReject,
  onApprove,
}: {
  readonly request: ReopenRequest;
  readonly timeZone: string;
  readonly isResponding: boolean;
  readonly note: string;
  readonly isSaving: boolean;
  readonly pendingDecision: ReopenDecision | undefined;
  readonly onStartRespond: () => void;
  readonly onCancelRespond: () => void;
  readonly onNoteChange: (value: string) => void;
  readonly onReject: () => void;
  readonly onApprove: () => void;
}): JSX.Element {
  const respondButtonRef = useRef<HTMLButtonElement>(null);
  const noteFieldRef = useRef<HTMLTextAreaElement>(null);
  const restoreFocusAfterCancelRef = useRef(false);

  // Opening the form focuses its field; Cancel returns to the Respond button
  // that the form replaced. A decision is handled by the list (ReopenTab).
  useEffect(() => {
    if (isResponding) {
      noteFieldRef.current?.focus();
    } else if (restoreFocusAfterCancelRef.current) {
      restoreFocusAfterCancelRef.current = false;
      respondButtonRef.current?.focus();
    }
  }, [isResponding]);

  return (
    <li className="flex flex-col rounded-[var(--radius)] border border-[var(--color-border)] bg-[var(--color-card)] p-4 shadow-[var(--shadow-card-resting)] md:grid md:grid-cols-[minmax(0,1fr)_auto] md:items-start md:gap-x-3">
      <div className="md:col-start-1 md:row-start-1">
        <ReopenRequestMeta request={r} timeZone={timeZone} />
      </div>

      <div className="md:col-span-2 md:row-start-2">
        <ReopenRequestNotes request={r} timeZone={timeZone} />
      </div>

      {r.status === "pending" && !isResponding && (
        <div className="mt-3 w-full md:col-start-2 md:row-start-1 md:mt-0 md:w-auto md:justify-self-end">
          <RespondButton
            onStartRespond={onStartRespond}
            isSaving={isSaving}
            buttonRef={respondButtonRef}
          />
        </div>
      )}

      {isResponding && (
        <div className="md:col-span-2 md:row-start-3">
          <ReopenRespondForm
            requestId={r.id}
            note={note}
            isPending={isSaving}
            pendingDecision={pendingDecision}
            textareaRef={noteFieldRef}
            onNoteChange={onNoteChange}
            onCancel={() => {
              restoreFocusAfterCancelRef.current = true;
              onCancelRespond();
            }}
            onReject={onReject}
            onApprove={onApprove}
          />
        </div>
      )}
    </li>
  );
}
