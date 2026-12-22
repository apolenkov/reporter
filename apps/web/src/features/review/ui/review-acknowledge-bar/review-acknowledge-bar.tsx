"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { ReviewAcknowledgementView } from "@weeklyreport/shared";
import type { JSX } from "react";
import { toast } from "sonner";

import { type AppTranslator, useTranslations } from "../../../../i18n/provider";
import { useQueryErrorHandler } from "../../../../shared/hooks/query/use-query-error-handler";
import { mutationErrorMessage } from "../../../../shared/lib/errors/mutation-error-message";
import { useTRPC } from "../../../../shared/lib/trpc/trpc-context";

export interface AcknowledgeGroup {
  readonly groupId: string;
  readonly label: string;
}

// Per-group Acknowledge on the live report — any access-holder, NOT gated by
// canReview. "Who acknowledged" roster is head/admin only.
export function ReviewAcknowledgeBar({
  reportId,
  groups,
  currentUserId,
  isHeadOrAdmin,
}: {
  readonly reportId: string;
  readonly groups: readonly AcknowledgeGroup[];
  readonly currentUserId: string;
  readonly isHeadOrAdmin: boolean;
}): JSX.Element | null {
  if (groups.length === 0) return null;
  return (
    <div className="flex flex-wrap items-center gap-3">
      {groups.map((group) => (
        <AcknowledgeGroupControl
          key={group.groupId}
          reportId={reportId}
          group={group}
          currentUserId={currentUserId}
          isHeadOrAdmin={isHeadOrAdmin}
        />
      ))}
    </div>
  );
}

function useAcknowledgeGroup(reportId: string, groupId: string, currentUserId: string) {
  const t = useTranslations("leadRecords");
  const errors = useTranslations("leadErrors");
  const trpc = useTRPC();
  const qc = useQueryClient();
  const acksQ = useQuery(trpc.review.acknowledgements.queryOptions({ reportId, groupId }));
  useQueryErrorHandler(acksQ, {
    event: "review.acknowledgements.load_failed",
    component: "ReviewAcknowledgeBar",
    procedure: "review.acknowledgements",
    context: { reportId, groupId },
  });
  // A failed roster must not read as "nobody acknowledged" — withhold it and inert the control.
  const acks: ReviewAcknowledgementView[] = acksQ.isError ? [] : (acksQ.data ?? []);
  const rosterUnavailable = acksQ.isError;
  // Own status is unknown until the roster loads: no click, no pressed state.
  const rosterLoading = acksQ.isPending;

  const ackMut = useMutation(
    trpc.review.acknowledge.mutationOptions({
      // Awaiting the refetch keeps the mutation pending until the roster shows
      // the receipt, so the control never re-enables in between.
      onSuccess: async () => {
        toast.success(t("review.acknowledge.acknowledged"));
        await qc
          .invalidateQueries(trpc.review.acknowledgements.pathFilter())
          .catch(() => undefined);
      },
      onError: (err: unknown) => {
        toast.error(mutationErrorMessage(err, errors("acknowledge.failed")));
      },
    }),
  );

  return {
    acks,
    acknowledged: acks.some((ack) => ack.userId === currentUserId),
    rosterUnavailable,
    rosterLoading,
    ackMut,
  };
}

function acknowledgeLabel(
  pending: boolean,
  rosterLoading: boolean,
  acknowledged: boolean,
  t: AppTranslator<"leadRecords">,
): string {
  if (pending) return t("review.acknowledge.acknowledging");
  if (rosterLoading) return t("review.acknowledge.loading");
  return acknowledged ? t("review.acknowledge.acknowledged") : t("review.acknowledge.action");
}

function AcknowledgementRoster({
  rosterUnavailable,
  isHeadOrAdmin,
  acks,
}: {
  readonly rosterUnavailable: boolean;
  readonly isHeadOrAdmin: boolean;
  readonly acks: readonly ReviewAcknowledgementView[];
}): JSX.Element | null {
  const t = useTranslations("leadRecords");
  if (rosterUnavailable) {
    return (
      <span className="text-compact text-[var(--color-destructive)]" role="alert">
        {t("review.acknowledge.couldNotLoad")}
      </span>
    );
  }
  if (isHeadOrAdmin && acks.length > 0) {
    return (
      <span className="text-compact text-[var(--color-muted-foreground)]">
        {t("review.acknowledge.seenBy", {
          names: acks.map((ack) => ack.userName ?? "—").join(", "),
        })}
      </span>
    );
  }
  return null;
}

function AcknowledgeGroupControl({
  reportId,
  group,
  currentUserId,
  isHeadOrAdmin,
}: {
  readonly reportId: string;
  readonly group: AcknowledgeGroup;
  readonly currentUserId: string;
  readonly isHeadOrAdmin: boolean;
}) {
  const t = useTranslations("leadRecords");
  const suffix = ` · ${group.label}`;
  const { acks, acknowledged, rosterUnavailable, rosterLoading, ackMut } = useAcknowledgeGroup(
    reportId,
    group.groupId,
    currentUserId,
  );

  return (
    <div className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        className="btn-press inline-flex items-center gap-1.5 max-md:min-h-[var(--touch-target-min)] rounded-[var(--radius-pill)] border border-[var(--color-border)] bg-transparent px-3 py-1 text-compact font-semibold text-[var(--color-foreground)] transition-colors hover:border-[var(--color-brand-accent)] disabled:cursor-not-allowed disabled:opacity-60"
        onClick={() => ackMut.mutate({ reportId, groupId: group.groupId })}
        disabled={ackMut.isPending || acknowledged || rosterUnavailable || rosterLoading}
        aria-pressed={rosterLoading ? undefined : acknowledged}
        aria-busy={ackMut.isPending || rosterLoading}
      >
        {acknowledgeLabel(ackMut.isPending, rosterLoading, acknowledged, t) + suffix}
      </button>
      <AcknowledgementRoster
        rosterUnavailable={rosterUnavailable}
        isHeadOrAdmin={isHeadOrAdmin}
        acks={acks}
      />
    </div>
  );
}
