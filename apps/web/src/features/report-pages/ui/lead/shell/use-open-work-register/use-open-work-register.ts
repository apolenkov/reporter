"use client";

import { useInfiniteQuery } from "@tanstack/react-query";
import type {
  LeadOpenWorkHistoryOccurrence,
  LeadOpenWorkHistoryOutput,
  LeadStatusOverviewOutput,
  ReportSectionReadModel,
} from "@weeklyreport/shared";
import { useCallback, useEffect, useMemo, useState } from "react";

import type { AppLocale } from "../../../../../../i18n/config";
import { useAppLocale } from "../../../../../../i18n/provider";
import { createTranslatorFor } from "../../../../../../i18n/translate";
import { mutationErrorMessage } from "../../../../../../shared/lib/errors/mutation-error-message";
import { useTRPC } from "../../../../../../shared/lib/trpc/trpc-context";
import type {
  ActiveRecordEditor,
  StatusOverviewModel,
  VerdictHandler,
} from "../../../../../report-sections";
import type { GuidedWeeklyStep } from "../guided-weekly-flow/guided-weekly-model";
import type { GuidedWeeklyFlowHandle } from "../guided-weekly-flow/use-guided-weekly-flow";
import { useGuidedWeeklyFlow } from "../guided-weekly-flow/use-guided-weekly-flow";
import {
  type OpenWorkRegisterItem,
  projectOpenWorkRegister,
} from "../lead-status-overview-2/open-work-register/open-work-register-model";
import { recordPanel } from "../overview-active-record/overview-active-record";
import { buildReversibleOverviewActions } from "../overview-record-state/overview-reversible-changes";
import type { OverviewUndoWrite, UndoOffer } from "../use-overview-record-editor/use-overview-undo";
import type { OverviewEditingResult, ReadyEditor } from "./use-overview-controller";

const OPEN_WORK_PAGE_SIZE = 25;
type CurrentItem = Pick<ReportSectionReadModel["items"][number], "stableId">;

export interface OpenWorkRegisterQuery {
  readonly openItems: readonly OpenWorkRegisterItem[];
  readonly terminalItems: readonly OpenWorkRegisterItem[];
  readonly priorOpenStableIds?: ReadonlySet<string> | undefined;
  readonly isLoading: boolean;
  readonly error: string | null;
  readonly retry: () => void;
  // The loaded register stays on screen and only its refresh failed.
  readonly stale?: { readonly updatedAt: number; readonly retrying: boolean } | undefined;
}

function repeatedCursor(
  pages: readonly LeadOpenWorkHistoryOutput[] | undefined,
  pageParams: readonly unknown[] | undefined,
): boolean {
  const next = pages?.at(-1)?.nextCursor;
  return next !== null && next !== undefined && pageParams?.includes(next) === true;
}

interface OpenWorkFailure {
  readonly cursorLoop: boolean;
  readonly pageFailed: boolean;
  readonly queryError: unknown;
}

function openWorkError(
  { cursorLoop, pageFailed, queryError }: OpenWorkFailure,
  locale: "en" | "ru",
): string | null {
  const t = createTranslatorFor(locale, "leadErrors");
  if (cursorLoop) return t("overview.openWorkRepeatedCursor");
  if (!pageFailed) return null;
  return mutationErrorMessage(queryError, t("overview.openWorkLoadFailed"));
}

function useOpenWorkQuery(reportId: string) {
  const trpc = useTRPC();
  return useInfiniteQuery(
    trpc.leadForm.openWork.infiniteQueryOptions(
      { reportId, limit: OPEN_WORK_PAGE_SIZE },
      {
        getNextPageParam: (lastPage: LeadOpenWorkHistoryOutput) => lastPage.nextCursor ?? undefined,
      },
    ),
  );
}

// A refresh that failed over loaded pages is not a missing register. While a next
// page is still owed, the kept data is incomplete: its own paging failure speaks
// for it, so a full refetch failing underneath must not relabel it as merely stale.
function keptRegister(query: {
  readonly data: unknown;
  readonly dataUpdatedAt: number;
  readonly isError: boolean;
  readonly isFetching: boolean;
  readonly isFetchNextPageError: boolean;
  readonly hasNextPage: boolean;
}) {
  if (!query.isError || !query.data || query.isFetchNextPageError || query.hasNextPage) {
    return undefined;
  }
  return { updatedAt: query.dataUpdatedAt, retrying: query.isFetching };
}

// Reads every page: the next one is requested as soon as the previous one lands.
function useOpenWorkPages(reportId: string) {
  const query = useOpenWorkQuery(reportId);
  const { data, fetchNextPage, isFetchingNextPage } = query;
  const cursorLoop = repeatedCursor(data?.pages, data?.pageParams);
  const stale = keptRegister(query);
  // A retry without data clears the error until it answers: keep the failure, and
  // with it the Retry button and its focus.
  const retryingFirstRead = !data && query.isFetching && query.errorUpdateCount > 0;
  const pageFailed = query.isError || query.isFetchNextPageError || retryingFirstRead;
  const hasUnreadPage = query.hasNextPage && !pageFailed && !cursorLoop;

  useEffect(() => {
    if (hasUnreadPage && !isFetchingNextPage) {
      void fetchNextPage();
    }
  }, [fetchNextPage, hasUnreadPage, isFetchingNextPage]);

  return {
    pages: data?.pages,
    failure: { cursorLoop, pageFailed: pageFailed && !stale, queryError: query.error },
    stale,
    isLoading: query.isLoading || isFetchingNextPage || hasUnreadPage,
    refetch: query.refetch,
  };
}

function useRegisterProjection(
  pages: readonly LeadOpenWorkHistoryOutput[] | undefined,
  currentItems: readonly CurrentItem[],
  locale: AppLocale,
) {
  const occurrences = useMemo(
    () =>
      (pages ?? []).flatMap((page): readonly LeadOpenWorkHistoryOccurrence[] => page.occurrences),
    [pages],
  );
  const register = useMemo(
    () => projectOpenWorkRegister(occurrences, currentItems, locale),
    [currentItems, locale, occurrences],
  );
  const priorOpenStableIds = useMemo(
    () =>
      new Set(
        projectOpenWorkRegister(occurrences, [], locale).openItems.map(
          (entry) => entry.occurrence.item.stableId,
        ),
      ),
    [locale, occurrences],
  );
  return { register, priorOpenStableIds };
}

/** Automatically exhausts report-keyset pages so gaps never truncate the register. */
export function useOpenWorkRegister(
  reportId: string,
  currentItems: readonly CurrentItem[],
): OpenWorkRegisterQuery {
  const locale = useAppLocale();
  const { pages, failure, stale, isLoading, refetch } = useOpenWorkPages(reportId);
  const { register, priorOpenStableIds } = useRegisterProjection(pages, currentItems, locale);
  const error = openWorkError(failure, locale);

  return {
    openItems: register.openItems,
    terminalItems: register.terminalItems,
    priorOpenStableIds,
    isLoading,
    error,
    stale,
    retry: () => {
      void refetch();
    },
  };
}

interface OverviewUndoHandle {
  readonly write: (change: OverviewUndoWrite) => Promise<boolean>;
  readonly announce: (offer: UndoOffer) => void;
}

export function usePendingActivityIds(): {
  readonly pendingActivityIds: ReadonlySet<string>;
  readonly onActivityFieldsPendingChange: (activityId: string, pending: boolean) => void;
} {
  const [pendingActivityIds, setPendingActivityIds] = useState<ReadonlySet<string>>(
    () => new Set(),
  );
  const onActivityFieldsPendingChange = useCallback(
    (activityId: string, pending: boolean): void => {
      setPendingActivityIds((current) => {
        if (current.has(activityId) === pending) return current;
        const next = new Set(current);
        if (pending) next.add(activityId);
        else next.delete(activityId);
        return next;
      });
    },
    [],
  );
  return { pendingActivityIds, onActivityFieldsPendingChange };
}

interface OverviewFlowInput {
  readonly targetReportId: string;
  readonly readyEditor: ReadyEditor | null;
  readonly model: StatusOverviewModel;
  readonly output: LeadStatusOverviewOutput;
  readonly editing: { readonly pendingInput: boolean; readonly writeFormOpen: boolean };
  readonly undo: Pick<OverviewUndoHandle, "write">;
  readonly onVerdict: VerdictHandler;
  readonly initialStep?: GuidedWeeklyStep | undefined;
}

export interface OverviewFlowResult {
  readonly openWork: OpenWorkRegisterQuery;
  readonly guided: GuidedWeeklyFlowHandle;
}

function lastWeekStart({ predecessor }: LeadStatusOverviewOutput): number | undefined {
  return predecessor.availability === "available" ? predecessor.periodStart.getTime() : undefined;
}

export function useOverviewFlow(input: OverviewFlowInput): OverviewFlowResult {
  const { targetReportId, readyEditor, output, editing, undo } = input;
  const openWork = useOpenWorkRegister(
    targetReportId,
    readyEditor?.draft.section.items ?? output.current.section.items,
  );
  const guided = useGuidedWeeklyFlow({
    reportId: targetReportId,
    editor: readyEditor,
    model: input.model,
    openWorkItems: openWork.openItems,
    priorOpenStableIds: openWork.priorOpenStableIds,
    pendingInput: editing.pendingInput,
    writeFormOpen: editing.writeFormOpen,
    writeWithUndo: undo.write,
    onVerdict: input.onVerdict,
    lastWeekStart: lastWeekStart(output),
    initialStep: input.initialStep,
  });
  return { openWork, guided };
}

export function buildOverviewActionBindings({
  readyEditor,
  dialog,
  model,
  undo,
  pendingInput,
  locale,
}: {
  readonly readyEditor: ReadyEditor | null;
  readonly dialog: OverviewEditingResult["dialog"];
  readonly model: StatusOverviewModel;
  readonly undo: OverviewUndoHandle;
  readonly pendingInput: boolean;
  readonly locale: AppLocale;
}): {
  readonly activeRecord: ActiveRecordEditor | null;
  readonly reversible: ReturnType<typeof buildReversibleOverviewActions>;
} {
  return {
    activeRecord: recordPanel({ editor: readyEditor, actions: dialog, model, undo, locale }),
    reversible: buildReversibleOverviewActions({
      readyEditor,
      pendingInput,
      write: undo.write,
      fallbackEditItemText: dialog.editItemText,
      locale,
    }),
  };
}
