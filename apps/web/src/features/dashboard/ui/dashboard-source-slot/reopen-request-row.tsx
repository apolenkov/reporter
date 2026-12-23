"use client";

import { formatOrganizationMomentWithYear, shortNameFromName } from "@weeklyreport/shared";
import { Button } from "@weeklyreport/ui/components/ui/button";
import { type JSX, type RefObject, useEffect, useRef } from "react";

import { useAppLocale, useTranslations } from "../../../../i18n/provider";
import {
  formatPeriodRangeWithYear,
  formatWeekLabel,
  joinPeriodLabel,
} from "../../../../shared/lib/format/format-date";
import { ReopenRespondForm } from "../../../../shared/ui/forms/reopen-respond-form";

interface DashboardReopenRequest {
  readonly id: string;
  readonly reason: string | null;
  readonly createdAt: string;
  readonly requestedBy: { readonly name: string };
  readonly report: {
    readonly periodStart: string;
    readonly periodEnd: string;
    readonly weekLabel: string | null;
  };
}

interface ReopenRequestRowProps {
  readonly request: DashboardReopenRequest;
  readonly timeZone: string;
  readonly isResponding: boolean;
  readonly note: string;
  readonly onNoteChange: (note: string) => void;
  readonly onStartRespond: () => void;
  readonly onCancel: () => void;
  readonly onReject: () => void;
  readonly onApprove: () => void;
  readonly isPending: boolean;
  readonly pendingDecision: "approved" | "rejected" | undefined;
}

function ReopenRequestHeader({
  request: r,
  timeZone,
  isResponding,
  isPending,
  onStartRespond,
  triggerRef,
}: {
  readonly request: DashboardReopenRequest;
  readonly timeZone: string;
  readonly isResponding: boolean;
  readonly isPending: boolean;
  readonly onStartRespond: () => void;
  readonly triggerRef: RefObject<HTMLButtonElement | null>;
}) {
  const locale = useAppLocale();
  const t = useTranslations("headDashboard");
  const weekLabel =
    locale === "ru" ? formatWeekLabel(r.report.periodStart, locale) : r.report.weekLabel;
  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-semibold text-[var(--color-foreground)]">
            {shortNameFromName(r.requestedBy.name)}
          </span>
          <span className="text-xs text-[var(--color-muted-foreground)]">
            {joinPeriodLabel(
              weekLabel,
              formatPeriodRangeWithYear(r.report.periodStart, r.report.periodEnd, locale),
              locale,
            )}
          </span>
        </div>
        <div className="text-xs text-[var(--color-muted-foreground)]">
          {t("reopen.requestedAt", {
            time: formatOrganizationMomentWithYear(new Date(r.createdAt), timeZone, locale),
          })}
        </div>
      </div>
      {!isResponding && (
        <Button
          ref={triggerRef}
          type="button"
          variant="outline"
          size="sm"
          className="max-md:w-full"
          disabled={isPending}
          onClick={onStartRespond}
        >
          {t("reopen.respond")}
        </Button>
      )}
    </div>
  );
}

export function ReopenRequestRow({
  request: r,
  timeZone,
  isResponding,
  note,
  onNoteChange,
  onStartRespond,
  onCancel,
  onReject,
  onApprove,
  isPending,
  pendingDecision,
}: ReopenRequestRowProps): JSX.Element {
  const respondButtonRef = useRef<HTMLButtonElement>(null);
  const responseFieldRef = useRef<HTMLTextAreaElement>(null);
  const restoreFocusAfterCancelRef = useRef(false);

  useEffect(() => {
    if (isResponding) {
      responseFieldRef.current?.focus();
      return;
    }

    if (restoreFocusAfterCancelRef.current) {
      restoreFocusAfterCancelRef.current = false;
      respondButtonRef.current?.focus();
    }
  }, [isResponding]);

  return (
    <li className="rounded-[var(--radius)] border border-[var(--color-border)] p-3">
      <ReopenRequestHeader
        request={r}
        timeZone={timeZone}
        isResponding={isResponding}
        isPending={isPending}
        onStartRespond={onStartRespond}
        triggerRef={respondButtonRef}
      />

      {r.reason && (
        <div className="mt-2 rounded-[var(--radius)] bg-[var(--color-surface-hover)] p-2 text-sm text-[var(--color-foreground)]">
          <span className="whitespace-pre-wrap">{r.reason}</span>
        </div>
      )}

      {isResponding && (
        <ReopenRespondForm
          requestId={r.id}
          note={note}
          textareaRef={responseFieldRef}
          onNoteChange={onNoteChange}
          onCancel={() => {
            restoreFocusAfterCancelRef.current = true;
            onCancel();
          }}
          onReject={onReject}
          onApprove={onApprove}
          isPending={isPending}
          pendingDecision={pendingDecision}
        />
      )}
    </li>
  );
}
