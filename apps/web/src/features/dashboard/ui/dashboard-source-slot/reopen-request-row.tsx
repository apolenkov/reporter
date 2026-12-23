"use client";

import { formatOrganizationMomentWithYear, shortNameFromName } from "@weeklyreport/shared";
import { Button } from "@weeklyreport/ui/components/ui/button";
import { Undo2 } from "lucide-react";
import { type JSX, type RefObject, useEffect, useRef } from "react";

import { useAppLocale, useTranslations } from "../../../../i18n/provider";
import { formatStoredWeekLabel } from "../../../../shared/lib/format/format-date";
import { ReopenRespondForm } from "../../../../shared/ui/forms/reopen-respond-form";
import { HOT_ROW_CLASS } from "../week-page/dashboard-hot-classes";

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
  return (
    <div className={HOT_ROW_CLASS}>
      <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--color-status-in-progress-fg)]">
        <Undo2 aria-hidden="true" className="size-4 shrink-0" />
        {t("queue.attentionReopenRequest")}
      </span>
      <span className="min-w-0 break-words text-sm font-semibold">
        {shortNameFromName(r.requestedBy.name)}
      </span>
      <div className="min-w-0 basis-full">
        {r.reason ? <p className="whitespace-pre-wrap break-words text-sm">{r.reason}</p> : null}
        <p className="text-compact text-[var(--color-muted-foreground)]">
          <span>{formatStoredWeekLabel(r.report.periodStart, r.report.weekLabel, locale)}</span>
          {" · "}
          <span>
            {t("reopen.requestedAt", {
              time: formatOrganizationMomentWithYear(new Date(r.createdAt), timeZone, locale),
            })}
          </span>
        </p>
      </div>
      {!isResponding && (
        <Button
          ref={triggerRef}
          type="button"
          variant="bare"
          className="ml-auto inline-flex min-h-[var(--touch-target-min)] items-center text-sm font-semibold text-[var(--color-brand-accent)]"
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
    <li className={isResponding ? "pb-3" : undefined}>
      <ReopenRequestHeader
        request={r}
        timeZone={timeZone}
        isResponding={isResponding}
        isPending={isPending}
        onStartRespond={onStartRespond}
        triggerRef={respondButtonRef}
      />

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
