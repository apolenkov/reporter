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

function ReopenRequestDetails({
  request: r,
  timeZone,
}: {
  readonly request: DashboardReopenRequest;
  readonly timeZone: string;
}) {
  const locale = useAppLocale();
  const t = useTranslations("headDashboard");
  return (
    <div className="min-w-0 basis-full">
      {r.reason ? (
        <p className="whitespace-pre-wrap break-words hyphens-auto text-sm">{r.reason}</p>
      ) : null}
      <p className="text-compact text-[var(--color-muted-foreground)]">
        <span>{formatStoredWeekLabel(r.report.periodStart, r.report.weekLabel, locale)}</span>
        {" · "}
        <span>
          {t("reopen.requestedAt", {
            time: formatOrganizationMomentWithYear(new Date(r.createdAt), timeZone, { locale }),
          })}
        </span>
      </p>
    </div>
  );
}

interface ReopenRequestHeaderProps {
  readonly request: DashboardReopenRequest;
  readonly timeZone: string;
  readonly isResponding: boolean;
  readonly isPending: boolean;
  readonly onStartRespond: () => void;
  readonly triggerRef: RefObject<HTMLButtonElement | null>;
}

function ReopenRequestHeader(header: ReopenRequestHeaderProps) {
  const { request: r, timeZone, isResponding, isPending, triggerRef, onStartRespond } = header;
  const t = useTranslations("headDashboard");
  return (
    <div className={HOT_ROW_CLASS}>
      <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--color-status-in-progress-fg)]">
        <Undo2 aria-hidden="true" className="size-4 shrink-0" />
        {t("queue.attentionReopenRequest")}
      </span>
      <span className="min-w-0 break-words hyphens-auto text-sm font-semibold">
        {shortNameFromName(r.requestedBy.name)}
      </span>
      <ReopenRequestDetails request={r} timeZone={timeZone} />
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

function useRespondFocus(isResponding: boolean, onCancel: () => void) {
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

  const cancel = (): void => {
    restoreFocusAfterCancelRef.current = true;
    onCancel();
  };
  return { triggerRef: respondButtonRef, fieldRef: responseFieldRef, cancel };
}

export function ReopenRequestRow(row: ReopenRequestRowProps): JSX.Element {
  const { request, isResponding, isPending } = row;
  const { triggerRef, fieldRef, cancel } = useRespondFocus(isResponding, row.onCancel);
  return (
    <li className={isResponding ? "pb-3" : undefined}>
      <ReopenRequestHeader
        request={request}
        timeZone={row.timeZone}
        isResponding={isResponding}
        isPending={isPending}
        onStartRespond={row.onStartRespond}
        triggerRef={triggerRef}
      />

      {isResponding && (
        <ReopenRespondForm
          requestId={request.id}
          note={row.note}
          textareaRef={fieldRef}
          onNoteChange={row.onNoteChange}
          onCancel={cancel}
          onReject={row.onReject}
          onApprove={row.onApprove}
          isPending={isPending}
          pendingDecision={row.pendingDecision}
        />
      )}
    </li>
  );
}
