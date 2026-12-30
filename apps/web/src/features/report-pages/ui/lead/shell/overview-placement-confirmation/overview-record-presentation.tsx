import { Dialog, DialogContent, DialogTitle } from "@weeklyreport/ui/components/ui/dialog";
import { useState } from "react";

import type { AppLocale } from "../../../../../../i18n/config";
import { type AppTranslator, useAppLocale, useTranslations } from "../../../../../../i18n/provider";
import { createTranslatorFor } from "../../../../../../i18n/translate";
import { usePhone } from "../../../../../../shared/hooks/viewport/use-phone";
import { stageDisplayName } from "../../../../../../shared/lib/format/stage/stage-label";
import { ConfirmationDialog } from "../../../../../../shared/ui/dialogs/confirmation-dialog";
import type {
  DecisionInput,
  RiskComposerProps,
  RiskInput,
  StatusOverviewModel,
  StatusOverviewRecordSlot,
} from "../../../../../report-sections";
import {
  PhoneWindowHeading,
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
  const locale = useAppLocale();
  const heading = recordComposerHeading(state, t);
  const singleStage = singleProductStage(state, view.eligibleStages);
  return (
    <div className="min-w-0 flex-1 space-y-1">
      <DialogTitle className="text-base">{heading}</DialogTitle>
      <p className="break-words text-compact text-muted-foreground">{state.parent.name}</p>
      {singleStage ? (
        <span className="rounded bg-[var(--color-surface-muted)] px-1.5 py-0.5 text-[var(--color-muted-foreground)]">
          {stageDisplayName(singleStage, locale)}
        </span>
      ) : null}
    </div>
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

function DiscardRecord({
  open,
  close,
  discard,
}: {
  readonly open: boolean;
  readonly close: () => void;
  readonly discard: () => void;
}) {
  const t = useTranslations("leadOverview");
  const records = useTranslations("leadRecords");
  return (
    <ConfirmationDialog
      open={open}
      title={t("rec.dt")}
      description={records("shared.dialogs.discardDescription")}
      confirmLabel={t("sh.ds")}
      cancelLabel={t("sh.ke")}
      variant="destructive"
      onConfirm={discard}
      onClose={close}
    />
  );
}

function focusPrimary(event: Event) {
  event.preventDefault();
  const dialog = event.target;
  if (dialog instanceof HTMLElement && !dialog.contains(document.activeElement)) {
    dialog.querySelector("textarea")?.focus();
  }
}

function useRecordDismissal({ record, state, view }: ComposerParts) {
  const [asking, setAsking] = useState(false);
  const dismiss = () => {
    if (view.dirty && !state.submission) setAsking(true);
    else record.close();
  };
  return {
    dismiss,
    question: (
      <DiscardRecord
        open={asking}
        discard={record.close}
        close={() => {
          setAsking(false);
        }}
      />
    ),
  };
}

function PhoneComposerHeading({ state, onClose }: PhoneComposerHeadingProps) {
  const heading = recordComposerHeading(state, useTranslations("leadRecords"));
  return (
    <>
      <DialogTitle className="sr-only">{heading}</DialogTitle>
      <PhoneWindowHeading title={heading} subtitle={state.parent.name} onClose={onClose} />
    </>
  );
}

interface PhoneComposerHeadingProps extends Pick<ComposerParts, "state"> {
  readonly onClose: () => void;
}

function ComposerHeading({
  state,
  view,
  phone,
  onClose,
}: PhoneComposerHeadingProps & Pick<ComposerParts, "view"> & { readonly phone: boolean }) {
  if (phone) return <PhoneComposerHeading state={state} onClose={onClose} />;
  return (
    <div className="flex flex-wrap items-start justify-between gap-2 text-xs max-sm:flex-col">
      <RecordComposerTitle state={state} view={view} />
    </div>
  );
}

const COMPOSER_CLASS = "gap-4 p-4 sm:max-w-3xl max-sm:max-w-full max-sm:max-h-dvh";
// The whole screen of a phone: the fields scroll, one button stays below them.
const COMPOSER_PHONE_CLASS =
  "flex h-dvh max-h-dvh max-w-full flex-col gap-0 rounded-none border-0 p-0 sm:max-w-full [&>form]:flex-1 [&>form]:p-4 [&>form>div:has(textarea)]:flex-1 [&>form>div:has(textarea)]:content-start [&_.lead-item-actions>button[type=button]]:hidden [&_.lead-item-actions>button[type=submit]]:w-full [&_.lead-item-actions]:border-t-0";

function RecordComposer(props: ComposerParts) {
  const { record, state, view } = props;
  const phone = usePhone();
  const { dismiss, question } = useRecordDismissal(props);
  const unloadGuardDialog = useInlineEditUnloadGuard(view.dirty, { keptInApp: true });
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) dismiss();
      }}
    >
      <DialogContent
        aria-describedby={undefined}
        showCloseButton={false}
        className={phone ? COMPOSER_PHONE_CLASS : COMPOSER_CLASS}
        data-record-composer={`finish-${state.kind}:${state.identity.stableId}`}
        onOpenAutoFocus={focusPrimary}
      >
        <ComposerHeading state={state} view={view} phone={phone} onClose={dismiss} />
        <RecordComposerForm record={{ ...record, close: dismiss }} state={state} view={view} />
        {question}
        {unloadGuardDialog}
      </DialogContent>
    </Dialog>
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
