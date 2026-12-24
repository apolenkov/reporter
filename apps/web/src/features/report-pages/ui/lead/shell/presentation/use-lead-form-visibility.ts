"use client";

import { useQuery } from "@tanstack/react-query";
import type { ComponentProps } from "react";

import { useQueryErrorHandler } from "../../../../../../shared/hooks/query/use-query-error-handler";
import type { SessionUser } from "../../../../../../shared/lib/auth/session-provider";
import { useTRPC } from "../../../../../../shared/lib/trpc/trpc-context";
import type { LoadProblem } from "../../../../../../shared/ui/feedback/stale-data/load-problem";
import {
  crossAuthorContentFetchEnabled,
  type CrossAuthorContentRow,
} from "../../../../../report-sections";
import type { RecordVisibility } from "../../../../../report-sections/client";
import { useRecordVisibility } from "../../../../../report-sections/client";
import { deriveDeckVisibility } from "../retained-record-copy-form/use-lead-form-data-helpers";
import type { RequiredRead } from "../use-lead-form-data/use-lead-form-required-reads";

export interface DeckVisibilityState {
  readonly recordVisibility: RecordVisibility;
  readonly visibilityHydrated: boolean;
  readonly setRecordVisibility: (next: RecordVisibility) => void;
  readonly isEveryone: boolean;
  readonly isForeignSlidesDeck: boolean;
  readonly toolbarVisibility: RecordVisibility;
}

export function useDeckVisibility({
  currentUserId,
  targetReportId,
  isSlidesMode,
  slidesAuthorId,
}: {
  readonly currentUserId: string | null;
  readonly targetReportId: string | null;
  readonly isSlidesMode: boolean;
  readonly slidesAuthorId: string | null;
}): DeckVisibilityState {
  const {
    visibility: recordVisibility,
    hydrated: visibilityHydrated,
    setVisibility: setRecordVisibility,
  } = useRecordVisibility(currentUserId, targetReportId);

  return {
    recordVisibility,
    visibilityHydrated,
    setRecordVisibility,
    isEveryone: recordVisibility === "everyone",
    ...deriveDeckVisibility({
      isSlidesMode,
      slidesAuthorId,
      currentUserId,
      recordVisibility,
    }),
  };
}

interface CrossAuthorContentInput {
  readonly targetReportId: string | null;
  readonly visibilityHydrated: boolean;
  readonly isEveryone: boolean;
  readonly isForeignSlidesDeck: boolean;
  readonly currentUserId: string | null;
  readonly sessionRole: SessionUser["role"] | null;
}

// Full-content only after hydrated Everyone; foreign slides never fetch.
function crossAuthorReadEnabled({
  currentUserId,
  sessionRole,
  targetReportId,
  visibilityHydrated,
  isEveryone,
  isForeignSlidesDeck,
}: CrossAuthorContentInput): boolean {
  return (
    currentUserId !== null &&
    sessionRole !== null &&
    crossAuthorContentFetchEnabled({
      hasReport: targetReportId !== null,
      visibilityHydrated,
      isEveryone,
      isOwnDeck: !isForeignSlidesDeck,
    })
  );
}

function useViewerContentQuery(
  { targetReportId, currentUserId, sessionRole }: CrossAuthorContentInput,
  enabled: boolean,
) {
  const trpc = useTRPC();
  const options = trpc.leadForm.crossAuthorContent.queryOptions({
    reportId: targetReportId ?? "",
  });
  // Client cache ownership is independent of the server's unchanged input.
  const viewerKey = {
    ...options.queryKey[1],
    clientViewer: { userId: currentUserId, role: sessionRole },
  };
  const queryKey: [(typeof options.queryKey)[0], typeof viewerKey] = [
    options.queryKey[0],
    viewerKey,
  ];
  return useQuery({ ...options, queryKey, enabled });
}

export function useCrossAuthorContent(input: CrossAuthorContentInput): CrossAuthorContentResult {
  const { targetReportId } = input;
  const enabled = crossAuthorReadEnabled(input);
  const query = useViewerContentQuery(input, enabled);
  // Log only: the form shows the failure in its notice or in an error block.
  useQueryErrorHandler(query, {
    event: "leadForm.crossAuthorContent.load_failed",
    component: "LeadForm",
    procedure: "leadForm.crossAuthorContent",
    context: { reportId: targetReportId === "" ? null : targetReportId },
  });
  return {
    data: enabled ? query.data : undefined,
    isPending: enabled && query.isPending,
    read: enabled ? query : null,
  };
}
export interface CrossAuthorContentResult {
  readonly data: readonly CrossAuthorContentRow[] | undefined;
  readonly isPending: boolean;
  // Null while the read is switched off, so an earlier failure says nothing.
  readonly read: (RequiredRead & ComponentProps<typeof LoadProblem>["query"]) | null;
}
