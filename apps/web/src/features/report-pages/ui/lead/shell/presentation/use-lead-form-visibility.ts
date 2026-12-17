"use client";

import { useQuery } from "@tanstack/react-query";

import { useTranslations } from "../../../../../../i18n/provider";
import { useQueryErrorHandler } from "../../../../../../shared/hooks/query/use-query-error-handler";
import type { SessionUser } from "../../../../../../shared/lib/auth/session-provider";
import { useTRPC } from "../../../../../../shared/lib/trpc/trpc-context";
import {
  crossAuthorContentFetchEnabled,
  type CrossAuthorContentRow,
} from "../../../../../report-sections";
import type { RecordVisibility } from "../../../../../report-sections/client";
import { useRecordVisibility } from "../../../../../report-sections/client";
import { deriveDeckVisibility } from "../retained-record-copy-form/use-lead-form-data-helpers";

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

// Full-content only after hydrated Everyone; foreign slides never fetch.
export function useCrossAuthorContent({
  currentUserId,
  sessionRole,
  targetReportId,
  visibilityHydrated,
  isEveryone,
  isForeignSlidesDeck,
}: {
  readonly targetReportId: string | null;
  readonly visibilityHydrated: boolean;
  readonly isEveryone: boolean;
  readonly isForeignSlidesDeck: boolean;
  readonly currentUserId: string | null;
  readonly sessionRole: SessionUser["role"] | null;
}): CrossAuthorContentResult {
  const trpc = useTRPC();
  const enabled =
    currentUserId !== null &&
    sessionRole !== null &&
    crossAuthorContentFetchEnabled({
      hasReport: targetReportId !== null,
      visibilityHydrated,
      isEveryone,
      isOwnDeck: !isForeignSlidesDeck,
    });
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
  const query = useQuery({ ...options, queryKey, enabled });
  const t = useTranslations("leadShell");
  useQueryErrorHandler(query, {
    event: "leadForm.crossAuthorContent.load_failed",
    component: "LeadForm",
    procedure: "leadForm.crossAuthorContent",
    context: { reportId: targetReportId || null },
    toastPrefix: t("queries.failedCoOwnerContent"),
  });
  return {
    data: enabled ? query.data : undefined,
    isPending: enabled && query.isPending,
  };
}
export interface CrossAuthorContentResult {
  readonly data: readonly CrossAuthorContentRow[] | undefined;
  readonly isPending: boolean;
}
