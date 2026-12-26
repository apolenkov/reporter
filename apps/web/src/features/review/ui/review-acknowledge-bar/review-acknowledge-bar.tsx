"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { ReviewAcknowledgementView } from "@weeklyreport/shared";
import { Button } from "@weeklyreport/ui/components/ui/button";
import { type JSX, useContext } from "react";
import { toast } from "sonner";

import { type AppTranslator, useTranslations } from "../../../../i18n/provider";
import { useQueryErrorHandler } from "../../../../shared/hooks/query/use-query-error-handler";
import { mutationErrorMessage } from "../../../../shared/lib/errors/mutation-error-message";
import { useTRPC } from "../../../../shared/lib/trpc/trpc-context";
import { PageStaleContext } from "../../../../shared/ui/feedback/stale-data/page-stale";
import { StaleDataNotice } from "../../../../shared/ui/feedback/stale-data/stale-data-notice";
import {
  StaleReadsProvider,
  useCombinedStaleRead,
  useStaleReadRegistration,
  useStaleReadsCovered,
} from "../../../../shared/ui/feedback/stale-data/stale-reads-registry";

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
  const covered = useStaleReadsCovered();
  if (groups.length === 0) return null;
  const controls = (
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
      {!covered && <RosterRefresh />}
    </div>
  );
  return covered ? controls : <StaleReadsProvider>{controls}</StaleReadsProvider>;
}

function RosterRefresh() {
  const stale = useCombinedStaleRead();
  return stale ? (
    <StaleDataNotice
      compact
      updatedAt={stale.updatedAt}
      retrying={stale.retrying}
      onRetry={stale.retry}
    />
  ) : null;
}

function useAcknowledgementsQuery(reportId: string, groupId: string) {
  const t = useTranslations("leadRecords");
  const trpc = useTRPC();
  const qc = useQueryClient();
  const acksQ = useQuery(trpc.review.acknowledgements.queryOptions({ reportId, groupId }));
  useQueryErrorHandler(acksQ, {
    event: "review.acknowledgements.load_failed",
    component: "ReviewAcknowledgeBar",
    procedure: "review.acknowledgements",
    context: { reportId, groupId },
  });
  const pageStale = useContext(PageStaleContext);
  useStaleReadRegistration(`roster:${reportId}:${groupId}`, {
    retryMissing: true,
    missingLabel: t("review.acknowledge.couldNotLoad"),
    errorUpdateCount: pageStale ? 0 : acksQ.errorUpdateCount,
    isError: acksQ.isError && !pageStale,
    data: acksQ.data,
    dataUpdatedAt: acksQ.dataUpdatedAt,
    isFetching: acksQ.isFetching,
    refetch: acksQ.refetch,
  });
  return { trpc, qc, acksQ, pageStale };
}

// A roster that never loaded must not read as "nobody acknowledged" — inert the control.
// Own status is unknown until the roster loads: no click, no pressed state.
// Awaiting the refetch keeps the mutation pending until the roster shows
// the receipt, so the control never re-enables in between.
// A loaded roster stays in use after a failed refresh; the page's stale notice speaks for it.
function useAcknowledgeGroup(reportId: string, groupId: string, currentUserId: string) {
  const t = useTranslations("leadRecords");
  const errors = useTranslations("leadErrors");
  const { trpc, qc, acksQ, pageStale } = useAcknowledgementsQuery(reportId, groupId);
  const combined = useCombinedStaleRead();
  const rosterUnavailable = acksQ.isError && acksQ.data === undefined;
  const acks: ReviewAcknowledgementView[] = acksQ.data ?? [];
  const ackMut = useMutation(
    trpc.review.acknowledge.mutationOptions({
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
    rosterQuiet: rosterUnavailable && (pageStale || (combined?.updatedAt ?? 0) > 0),
    rosterLoading: acksQ.isPending,
    ackMut,
  };
}

function acknowledgeLabels({ t, group }: AcknowledgeControlButtonProps) {
  const suffix = ` · ${group.label}`;
  return {
    action: t("review.acknowledge.action") + suffix,
    acknowledged: t("review.acknowledge.acknowledged") + suffix,
    loading: t("review.acknowledge.loading") + suffix,
    pending: t("review.acknowledge.acknowledging") + suffix,
  };
}

function acknowledgeState(props: AcknowledgeControlButtonProps) {
  if (props.pending) return "pending";
  if (props.rosterLoading) return "loading";
  return props.acknowledged ? "acknowledged" : "action";
}

function RosterMissing({ quiet }: { readonly quiet: boolean }): JSX.Element {
  const t = useTranslations("leadRecords");
  return quiet ? (
    <span className="text-compact text-[var(--color-muted-foreground)]">
      {t("review.acknowledge.notLoadedYet")}
    </span>
  ) : (
    <span className="text-compact text-[var(--color-destructive)]" role="alert">
      {t("review.acknowledge.couldNotLoad")}
    </span>
  );
}

function SeenBy({ acks }: { readonly acks: readonly ReviewAcknowledgementView[] }): JSX.Element {
  const t = useTranslations("leadRecords");
  return (
    <span className="text-compact text-[var(--color-muted-foreground)]">
      {t("review.acknowledge.seenBy", {
        names: acks.map((ack) => ack.userName ?? "—").join(", "),
      })}
    </span>
  );
}

function AcknowledgementRoster({
  rosterUnavailable,
  rosterQuiet,
  isHeadOrAdmin,
  acks,
}: {
  readonly rosterUnavailable: boolean;
  readonly rosterQuiet: boolean;
  readonly isHeadOrAdmin: boolean;
  readonly acks: readonly ReviewAcknowledgementView[];
}): JSX.Element | null {
  if (rosterUnavailable) return <RosterMissing quiet={rosterQuiet} />;
  return isHeadOrAdmin && acks.length > 0 ? <SeenBy acks={acks} /> : null;
}

interface AcknowledgeControlButtonProps {
  readonly reportId: string;
  readonly group: AcknowledgeGroup;
  readonly acknowledged: boolean;
  readonly rosterUnavailable: boolean;
  readonly rosterLoading: boolean;
  readonly pending: boolean;
  readonly t: AppTranslator<"leadRecords">;
  readonly onAcknowledge: () => void;
}

function AcknowledgeControlButton(props: AcknowledgeControlButtonProps) {
  const labels = acknowledgeLabels(props);
  return (
    <Button
      type="button"
      variant="ghost"
      size="touch"
      className="px-4 text-left font-semibold text-[var(--color-brand-accent)] hover:underline"
      onClick={props.onAcknowledge}
      disabled={props.acknowledged || props.rosterUnavailable}
      busy={props.pending || props.rosterLoading}
      reserveLabels={Object.values(labels)}
      aria-pressed={props.rosterLoading ? undefined : props.acknowledged}
    >
      {labels[acknowledgeState(props)]}
    </Button>
  );
}

interface AcknowledgeGroupControlProps {
  readonly reportId: string;
  readonly group: AcknowledgeGroup;
  readonly currentUserId: string;
  readonly isHeadOrAdmin: boolean;
}

function AcknowledgeGroupControl(props: AcknowledgeGroupControlProps) {
  const t = useTranslations("leadRecords");
  const state = useAcknowledgeGroup(props.reportId, props.group.groupId, props.currentUserId);
  return (
    <div className="flex flex-wrap items-center gap-2">
      <AcknowledgeControlButton
        reportId={props.reportId}
        group={props.group}
        acknowledged={state.acknowledged}
        rosterUnavailable={state.rosterUnavailable}
        rosterLoading={state.rosterLoading}
        pending={state.ackMut.isPending}
        t={t}
        onAcknowledge={() => {
          state.ackMut.mutate({ reportId: props.reportId, groupId: props.group.groupId });
        }}
      />
      <AcknowledgementRoster
        rosterUnavailable={state.rosterUnavailable}
        rosterQuiet={state.rosterQuiet}
        isHeadOrAdmin={props.isHeadOrAdmin}
        acks={state.acks}
      />
    </div>
  );
}
