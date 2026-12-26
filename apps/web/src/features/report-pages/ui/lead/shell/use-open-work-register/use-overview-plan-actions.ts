"use client";

import type { LeadStatusOverviewOutput } from "@weeklyreport/shared";
import { useEffect, useRef, useState } from "react";

import type { AppLocale } from "../../../../../../i18n/config";
import { type AppTranslator, useAppLocale, useTranslations } from "../../../../../../i18n/provider";
import type { StatusOverviewItem, StatusOverviewModel } from "../../../../../report-sections";
import type { OpenWorkRegisterItem } from "../lead-status-overview-2/open-work-register/open-work-register-model";
import { useRetainedOverviewState } from "../overview-input-provider/overview-input-provider";
import {
  createOpenWorkPlanState,
  createOverviewPlanState,
  type OverviewPlanFields,
  overviewPlanRecoveryReason,
  type OverviewPlanState,
  type PlanOutcome,
} from "../overview-placement-confirmation/overview-plan-command";
import {
  executePlan,
  planOpenBlocked,
  type PlanRunContext,
  promotePlanItem,
} from "../overview-placement-confirmation/overview-plan-execution";
import type { LeadFormEditorHandle } from "../use-lead-form-data/use-lead-form-editor";
import { useOverviewFocusReturn } from "./use-overview-focus-return";

type ReadyEditor = Extract<LeadFormEditorHandle, { status: "ready" }>;

function priorSection(output: LeadStatusOverviewOutput, item: StatusOverviewItem) {
  return item.source === "previous" && output.predecessor.availability === "available"
    ? output.predecessor
    : null;
}

interface PlanCapture {
  readonly model: StatusOverviewModel;
  readonly item: StatusOverviewItem;
  readonly mode: "resolve" | "restore";
}

function capturePlan(
  editor: ReadyEditor,
  output: LeadStatusOverviewOutput,
  { model, item, mode }: PlanCapture,
) {
  if (!item.recordId || !item.stableId) return null;
  const recordId = item.recordId;
  const previous = priorSection(output, item);
  if (item.source === "previous" && !previous) return null;
  const records = previous?.section.items ?? editor.draft.section.items;
  const raw = records.find((record) => record.id === recordId);
  if (!raw) return null;
  const source = previous
    ? {
        kind: "prior" as const,
        reportId: previous.reportId,
        recordId: item.recordId,
      }
    : { kind: "current" as const, recordId: item.recordId };
  return createOverviewPlanState(editor, model, { item, raw, source, mode });
}

function useMountedFlag() {
  const active = useRef(false);
  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
    };
  }, []);
  return active;
}

interface PlanDialogInput {
  readonly dialog: OverviewPlanState | null;
  readonly error: string | null;
  readonly setDialog: PlanRunContext["setDialog"];
  readonly setError: PlanRunContext["setError"];
  readonly running: PlanRunContext["running"];
  readonly execute: (state: OverviewPlanState) => Promise<void>;
}

function outcomeChooser({ dialog, setDialog, setError, running, execute }: PlanDialogInput) {
  return (outcome: PlanOutcome) => {
    if (!dialog || running.current) return;
    const next = { ...dialog, fields: { ...dialog.fields, outcome } };
    setDialog(next);
    setError(null);
    if (outcome === "done") void execute(next);
  };
}

function usePlanDialogControls(input: PlanDialogInput) {
  const { dialog, error, setDialog, setError, running, execute } = input;
  const errorsT = useTranslations("leadErrors");
  return {
    change: (patch: Partial<OverviewPlanFields>) => {
      if (running.current) return;
      setDialog((current) =>
        current ? { ...current, fields: { ...current.fields, ...patch } } : current,
      );
      // A new parent brings its own stage set, so the old stage error is stale.
      if (patch.parent && error === errorsT("validation.stageRequired")) setError(null);
    },
    choose: outcomeChooser(input),
    submit: () => {
      if (dialog) void execute(dialog);
    },
    close: () => {
      if (!running.current) {
        setDialog(null);
        setError(null);
      }
    },
  };
}

export interface OverviewPlanActionsResult {
  readonly change: (patch: Partial<OverviewPlanFields>) => void;
  readonly choose: (outcome: PlanOutcome) => void;
  readonly submit: () => void;
  readonly close: () => void;
  readonly dialog: OverviewPlanState | null;
  readonly pending: boolean;
  readonly error: string | null;
  readonly recoveryReason: string | null;
  readonly blockedReason: string | null;
  readonly resolve: (item: StatusOverviewItem, focusKey?: string) => void;
  readonly restore: (item: StatusOverviewItem, focusKey?: string) => void;
  readonly promote: (item: StatusOverviewItem) => void;
  readonly openWork: (item: OpenWorkRegisterItem) => void;
}

interface PlanStore {
  readonly locale: AppLocale;
  readonly errorsT: AppTranslator<"leadErrors">;
  readonly dialog: OverviewPlanState | null;
  readonly error: string | null;
  readonly pending: boolean;
  readonly rememberFocus: (explicitOriginKey?: string) => void;
  readonly recoveryReason: string | null;
  readonly ctx: PlanRunContext;
  readonly execute: (state: OverviewPlanState) => Promise<void>;
}

// The dialog, its progress and the focus it returns to.
function usePlanStore(editor: ReadyEditor | null, reportId: string): PlanStore {
  const locale = useAppLocale();
  const errorsT = useTranslations("leadErrors");
  const [dialog, setDialog] = useRetainedOverviewState("plan", reportId);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const running = useRef(false);
  const active = useMountedFlag();
  const [owner] = useState(() => Symbol("overview-plan-actions"));
  const rememberFocus = useOverviewFocusReturn(dialog !== null);
  const recoveryReason = overviewPlanRecoveryReason(editor, dialog, { owner, locale });

  const ctx: PlanRunContext = {
    editor,
    owner,
    running,
    active,
    setError,
    setPending,
    setDialog,
  };
  const execute = (state: OverviewPlanState): Promise<void> => executePlan(ctx, state, locale);
  return { locale, errorsT, dialog, error, pending, rememberFocus, recoveryReason, ctx, execute };
}

interface PlanOpenerInput {
  readonly store: PlanStore;
  readonly output: LeadStatusOverviewOutput;
  readonly model: StatusOverviewModel;
  readonly otherInputOpen: boolean;
}

function planOpeners({ store, output, model, otherInputOpen }: PlanOpenerInput) {
  const { dialog, rememberFocus, ctx, execute, locale } = store;
  const { editor, running, setError, setDialog } = ctx;
  const open = (item: StatusOverviewItem, mode: "resolve" | "restore", focusKey?: string) => {
    if (!editor || planOpenBlocked(editor, otherInputOpen, { dialog, running })) return;
    const next = capturePlan(editor, output, { model, item, mode });
    if (!next) return;
    rememberFocus(focusKey);
    setError(null);
    setDialog(next);
    if (mode === "restore") void execute(next);
  };
  return {
    promote: (item: StatusOverviewItem): void => {
      void promotePlanItem(ctx, item, { otherInputOpen, locale });
    },
    resolve: (item: StatusOverviewItem, focusKey?: string) => {
      open(item, "resolve", focusKey);
    },
    restore: (item: StatusOverviewItem, focusKey?: string) => {
      open(item, "restore", focusKey);
    },
    openWork: (item: OpenWorkRegisterItem) => {
      if (!editor || planOpenBlocked(editor, otherInputOpen, { dialog, running })) return;
      rememberFocus();
      setError(null);
      setDialog(createOpenWorkPlanState(editor, item));
    },
  };
}

interface UseOverviewPlanActionsOptions {
  readonly model: StatusOverviewModel;
  readonly otherInputOpen: boolean;
}

export function useOverviewPlanActions(
  editor: ReadyEditor | null,
  output: LeadStatusOverviewOutput,
  { model, otherInputOpen }: UseOverviewPlanActionsOptions,
): OverviewPlanActionsResult {
  const store = usePlanStore(editor, output.current.reportId);
  const { dialog, error, ctx, execute } = store;
  const openers = planOpeners({ store, output, model, otherInputOpen });
  const controls = usePlanDialogControls({
    dialog,
    error,
    setDialog: ctx.setDialog,
    setError: ctx.setError,
    running: ctx.running,
    execute,
  });

  return {
    dialog,
    pending: store.pending,
    error,
    recoveryReason: store.recoveryReason,
    blockedReason: editor
      ? editor.outcomes.blockedReason
      : store.errorsT("overview.editingUnavailable"),
    ...openers,
    ...controls,
  };
}
