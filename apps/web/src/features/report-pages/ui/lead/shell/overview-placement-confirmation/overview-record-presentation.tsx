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
import type { OverviewRecordState } from "../overview-record-state/overview-record-state";
import type { ReadyEditor } from "../use-open-work-register/use-overview-controller";
import { overviewRecordScopeReason, overviewRecordView } from "./overview-record-context";

interface RecordActions {
  readonly state: OverviewRecordState | null;
  readonly submit: () => void;
  readonly close: () => void;
  readonly switchKind?: (() => void) | undefined;
  readonly changeRisk: (value: RiskInput) => void;
  readonly changeDecision: (value: DecisionInput) => void;
}

interface ComposerParts {
  readonly record: RecordActions;
  readonly state: OverviewRecordState;
  readonly view: RiskComposerProps["view"];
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

function RecordComposerTitle({ state, view }: Pick<ComposerParts, "state" | "view">) {
  const t = useTranslations("leadRecords");
  const heading = recordComposerHeading(state, t);
  const singleStage = singleProductStage(state, view.eligibleStages);
  return (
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
  );
}

function RecordKindSwitch({ record, state }: Pick<ComposerParts, "record" | "state">) {
  const t = useTranslations("leadRecords");
  if (!record.switchKind || state.submission || state.baseline) return null;
  return (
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
  );
}

function RecordComposerForm({ record, state, view }: ComposerParts) {
  const common = { view, onSubmit: record.submit, onCancel: record.close };
  return state.kind === "risk" ? (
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
  );
}

function RecordComposer({ record, state, view }: ComposerParts) {
  const unloadGuardDialog = useInlineEditUnloadGuard(view.dirty, { keptInApp: true });
  return (
    <div>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs">
        <RecordComposerTitle state={state} view={view} />
        <RecordKindSwitch record={record} state={state} />
      </div>
      <RecordComposerForm record={record} state={state} view={view} />
      {unloadGuardDialog}
    </div>
  );
}

interface OverviewRecordPresentationOptions {
  readonly record: RecordActions;
  readonly locale?: AppLocale | undefined;
}

export function overviewRecordPresentation(
  editor: ReadyEditor | null,
  model: StatusOverviewModel,
  { record, locale = "en" }: OverviewRecordPresentationOptions,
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
      view={overviewRecordView(editor, state, { blocked, locale })}
    />
  );
  return unit && !blocked
    ? { slot: { unitKey: unit.key, content }, recovery: null }
    : { slot: undefined, recovery: content };
}
