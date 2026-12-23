import { Button } from "@weeklyreport/ui/components/ui/button";

import type { AppLocale } from "../../../../../../i18n/config";
import { type AppTranslator, useTranslations } from "../../../../../../i18n/provider";
import { createTranslatorFor } from "../../../../../../i18n/translate";
import type {
  DecisionInput,
  RiskComposerProps,
  RiskInput,
  StatusOverviewModel,
  StatusOverviewRecordSlot,
} from "../../../../../report-sections";
import {
  StatusOverviewInlineDecisionForm,
  StatusOverviewInlineRiskForm,
  useInlineEditUnloadGuard,
} from "../../../../../report-sections/client";
import {
  isRecordInputEdited,
  type OverviewRecordState,
} from "../overview-record-state/overview-record-state";
import type { ReadyEditor } from "../use-open-work-register/use-overview-controller";
import {
  canCloseSubmittedRecord,
  holdsUnresolvedAttempt,
  overviewRecordEligibleStages,
  overviewRecordScopeReason,
} from "./overview-record-context";
interface RecordActions {
  readonly state: OverviewRecordState | null;
  readonly submit: () => void;
  readonly close: () => void;
  readonly switchKind?: () => void;
  readonly changeRisk: (value: RiskInput) => void;
  readonly changeDecision: (value: DecisionInput) => void;
}

function recordPending(
  editor: ReadyEditor | null,
  submission: OverviewRecordState["submission"],
  recovery: ReadyEditor["draft"]["saveRecovery"] | undefined,
) {
  if (!submission || submission.discard?.notSent) return false;
  return (
    submission.phase !== "saving" ||
    (recovery?.pendingTransports ?? 0) > 0 ||
    recovery?.phase === "pending" ||
    editor?.draft.autosave.isInFlight === true
  );
}

function saveRecoveryMessage(
  needsReconciliation: boolean,
  retry: boolean,
  locale: AppLocale,
): string | null {
  const t = createTranslatorFor(locale, "leadErrors");
  if (needsReconciliation) return t("overview.saveNeedsReconciliation");
  if (retry) return t("overview.saveNotConfirmed");
  return null;
}

function recordMessage(
  {
    diverged,
    detached,
    unresolved,
    message,
    blocked,
    recoveryMessage,
  }: {
    readonly diverged: boolean;
    readonly detached: boolean;
    readonly unresolved: boolean;
    readonly message: string | null;
    readonly blocked: string | null;
    readonly recoveryMessage: string | null;
  },
  locale: AppLocale,
): string | null {
  const t = createTranslatorFor(locale, "leadErrors");
  if (diverged) return message;
  if (detached) return t("overview.inputCannotSaveDetached");
  if (unresolved) return t("overview.saveUnresolved");
  return blocked ?? message ?? recoveryMessage;
}

function recordSaveProgress(
  editor: ReadyEditor | null,
  state: OverviewRecordState,
  locale: AppLocale,
) {
  const submission = state.submission;
  const token = submission?.discard?.token ?? submission?.token;
  const recovery = editor?.draft.saveRecovery;
  const matchingRecovery = recovery?.token === token ? recovery : null;
  const notSent = submission?.discard?.notSent === true;
  const pending = recordPending(editor, submission, matchingRecovery);
  const retry = notSent || matchingRecovery?.phase === "ambiguous";
  const recoveryMessage = saveRecoveryMessage(
    matchingRecovery?.phase === "reconciliation",
    retry,
    locale,
  );
  return { pending, retry, recoveryMessage };
}

function recordView(
  editor: ReadyEditor | null,
  state: OverviewRecordState,
  blocked: string | null,
  locale: AppLocale,
): RiskComposerProps["view"] {
  const errors = createTranslatorFor(locale, "leadErrors");
  const records = createTranslatorFor(locale, "leadRecords");
  const common = createTranslatorFor(locale, "common");
  const { pending, retry, recoveryMessage } = recordSaveProgress(editor, state, locale);
  const detached = canCloseSubmittedRecord(editor, state);
  const unresolved =
    (!editor || editor.view.viewModel.isReadOnly) &&
    state.submission !== null &&
    holdsUnresolvedAttempt(editor, state.submission);
  return {
    defaultDetailsOpen: true,
    compactContext: true,
    eligibleStages: overviewRecordEligibleStages(editor, state),
    authorName: editor?.draft.section.authorName ?? errors("overview.unavailable"),
    errors: state.errors,
    message: recordMessage(
      {
        diverged: state.submission?.phase === "diverged",
        detached,
        unresolved,
        message: state.message,
        blocked,
        recoveryMessage,
      },
      locale,
    ),
    cancelLabel: detached ? records("overview.record.closeEditor") : common("actions.cancel"),
    dirty: isRecordInputEdited(state),
    pending: !blocked && !detached && pending,
    canSubmit: !blocked && !detached && !pending && (!state.submission || retry),
  };
}

function recordComposerHeading(
  state: OverviewRecordState,
  t: AppTranslator<"leadRecords">,
): string {
  if (state.baseline !== null) {
    return t("overview.record.composerEdit", {
      kind:
        state.kind === "risk" ? t("overview.record.riskKind") : t("overview.record.decisionKind"),
    });
  }
  return state.kind === "risk" ? t("overview.record.newRisk") : t("overview.record.newDecision");
}

function singleProductStage(
  state: OverviewRecordState,
  eligibleStages: readonly string[],
): string | undefined {
  if (state.parent.kind !== "product") return undefined;
  if (eligibleStages.length !== 1 || state.value.stageNames.length !== 1) return undefined;
  return state.value.stageNames[0];
}

function RecordComposer({
  record,
  state,
  view,
}: {
  readonly record: RecordActions;
  readonly state: OverviewRecordState;
  readonly view: RiskComposerProps["view"];
}) {
  const t = useTranslations("leadRecords");
  const unloadGuardDialog = useInlineEditUnloadGuard(view.dirty, { keptInApp: true });
  const common = { view, onSubmit: record.submit, onCancel: record.close };
  const heading = recordComposerHeading(state, t);
  const singleStage = singleProductStage(state, view.eligibleStages);
  const canSwitch = Boolean(record.switchKind && !state.submission && !state.baseline);
  return (
    <div>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="font-semibold uppercase tracking-[0.06em] text-[var(--color-foreground)]">
            {heading}
          </span>
          <span className="text-[var(--color-muted-foreground)]">· {state.parent.name}</span>
          {singleStage ? (
            <span className="rounded bg-[var(--color-surface-muted)] px-1.5 py-0.5 text-[var(--color-muted-foreground)]">
              {singleStage}
            </span>
          ) : null}
        </div>
        {canSwitch ? (
          <Button
            variant="bare"
            type="button"
            onClick={record.switchKind}
            className="text-compact font-medium text-[var(--color-primary)] underline underline-offset-2"
          >
            {state.kind === "risk"
              ? t("overview.record.switchToDecision")
              : t("overview.record.switchToRisk")}
          </Button>
        ) : null}
      </div>
      {state.kind === "risk" ? (
        <StatusOverviewInlineRiskForm
          {...common}
          target={{ kind: "risk", parent: state.parent }}
          value={state.value}
          onChange={record.changeRisk}
        />
      ) : (
        <StatusOverviewInlineDecisionForm
          {...common}
          target={{ kind: "decision", parent: state.parent }}
          value={state.value}
          onChange={record.changeDecision}
        />
      )}
      {unloadGuardDialog}
    </div>
  );
}

export function overviewRecordPresentation(
  editor: ReadyEditor | null,
  model: StatusOverviewModel,
  record: RecordActions,
  locale: AppLocale = "en",
): { slot: StatusOverviewRecordSlot | undefined; recovery: React.ReactNode } {
  const state = record.state;
  if (!state) return { slot: undefined, recovery: null };
  const unit = model.units.find(
    (candidate) =>
      candidate.kind === state.parent.kind &&
      candidate.id === state.parent.id &&
      !candidate.historical,
  );
  const blocked =
    overviewRecordScopeReason(editor, state, locale) ??
    (unit ? null : createTranslatorFor(locale, "leadErrors")("overview.reportingUnitUnavailable"));
  const content = (
    <RecordComposer
      record={record}
      state={state}
      view={recordView(editor, state, blocked, locale)}
    />
  );
  return unit && !blocked
    ? { slot: { unitKey: unit.key, content }, recovery: null }
    : { slot: undefined, recovery: content };
}
