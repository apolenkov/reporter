"use client";

import { Button } from "@weeklyreport/ui/components/ui/button";
import {
  type JSX,
  type KeyboardEvent,
  type RefObject,
  type SubmitEvent,
  useEffect,
  useRef,
} from "react";

import { useTranslations } from "../../../../../../i18n/provider";
import { useDiscardGuard } from "../../../../../../shared/ui/dialogs/use-discard-guard";
import { useInlineEditUnloadGuard } from "../../../../../report-sections/client";
import { isPlanInputEdited, type PlanOutcome } from "./overview-plan-command";
import { BUTTON, type ComposerProps, OutcomeFields } from "./overview-plan-composer-fields";

function isSubmitShortcut(event: KeyboardEvent<HTMLFormElement>): boolean {
  return event.key === "Enter" && (event.ctrlKey || event.metaKey);
}

function handleComposerKey(
  event: KeyboardEvent<HTMLFormElement>,
  { pending, onSubmit }: ComposerProps,
  { requestClose, canSubmit }: { readonly requestClose: () => void; readonly canSubmit: boolean },
) {
  if (event.key === "Escape" && !pending) {
    event.preventDefault();
    event.stopPropagation();
    requestClose();
  }
  if (isSubmitShortcut(event)) {
    event.preventDefault();
    if (canSubmit) onSubmit();
  }
}

function OutcomeSaveButton({
  state,
  pending,
  disabled,
}: Pick<ComposerProps, "state" | "pending"> & { readonly disabled: boolean }) {
  const t = useTranslations("leadRecords");
  if (state.mode !== "restore" && state.fields.outcome === null) return null;
  const label =
    state.mode === "restore" ? t("overview.plan.restorePlan") : t("overview.plan.saveOutcome");
  return (
    <Button
      type="submit"
      size="touch"
      disabled={disabled && !pending}
      busy={pending}
      pendingLabel={t("overview.plan.savingOutcome")}
    >
      {label}
    </Button>
  );
}

function ComposerMessages({
  error,
  recoveryReason,
  blockedReason,
}: Pick<ComposerProps, "error" | "recoveryReason" | "blockedReason">) {
  return (
    <>
      {error || recoveryReason ? (
        <p role="alert" className="break-words text-sm text-[var(--color-destructive)]">
          {error ?? recoveryReason}
        </p>
      ) : null}
      {blockedReason && !recoveryReason ? (
        <p role="status" className="text-sm text-[var(--color-muted-foreground)]">
          {blockedReason}
        </p>
      ) : null}
    </>
  );
}

function ComposerActions({
  state,
  pending,
  canSubmit,
  onCancel,
}: Pick<ComposerProps, "state" | "pending"> & {
  readonly canSubmit: boolean;
  readonly onCancel: () => void;
}) {
  const common = useTranslations("common");
  return (
    <div className="flex flex-wrap gap-2">
      <OutcomeSaveButton state={state} pending={pending} disabled={!canSubmit} />
      <Button type="button" variant="ghost" size="touch" disabled={pending} onClick={onCancel}>
        {common("actions.cancel")}
      </Button>
    </div>
  );
}

const CHOICES = [
  { value: "done" },
  { value: "continue" },
  { value: "plan_next" },
  { value: "wont_do" },
] as const;
const ACTIVE_ITEM_CHOICES = CHOICES.filter(({ value }) => value === "done" || value === "wont_do");

const CHOICE_LABEL_KEYS = {
  done: "overview.plan.done",
  continue: "overview.plan.continue",
  plan_next: "overview.plan.planNext",
  wont_do: "overview.plan.wontDo",
} as const;

function OutcomeChoiceButton({
  value,
  pressed,
  buttonRef,
  onChoose,
}: Pick<ComposerProps, "onChoose"> & {
  readonly value: PlanOutcome;
  readonly pressed: boolean;
  readonly buttonRef: RefObject<HTMLButtonElement | null> | undefined;
}) {
  const t = useTranslations("leadRecords");
  return (
    <Button
      variant="bare"
      ref={buttonRef}
      type="button"
      aria-pressed={pressed}
      className={`${BUTTON} border border-[var(--color-border-strong)] aria-pressed:bg-[var(--color-surface-hover)]`}
      onClick={() => {
        onChoose(value);
      }}
    >
      {t(CHOICE_LABEL_KEYS[value])}
    </Button>
  );
}

function OutcomeChoiceGroup({
  state: { fields, unitKey },
  firstChoice,
  onChoose,
}: Pick<ComposerProps, "state" | "onChoose"> & {
  readonly firstChoice: RefObject<HTMLButtonElement | null>;
}) {
  const t = useTranslations("leadRecords");
  const choices = unitKey === null ? CHOICES : ACTIVE_ITEM_CHOICES;
  return (
    <div
      role="group"
      aria-label={t("overview.plan.planOutcomeAria")}
      className="flex flex-wrap gap-2"
    >
      {choices.map((choice, index) => (
        <OutcomeChoiceButton
          key={choice.value}
          value={choice.value}
          buttonRef={index === 0 ? firstChoice : undefined}
          pressed={fields.outcome === choice.value}
          onChoose={onChoose}
        />
      ))}
    </div>
  );
}

function PlanOutcomeFieldset({
  composer,
  firstChoice,
}: {
  readonly composer: ComposerProps;
  readonly firstChoice: RefObject<HTMLButtonElement | null>;
}) {
  const t = useTranslations("leadRecords");
  const { state, pending, recoveryReason, onChoose, onChange } = composer;
  return (
    <fieldset disabled={pending || recoveryReason !== null} className="min-w-0 space-y-3">
      {state.mode !== "restore" ? (
        <>
          <OutcomeChoiceGroup state={state} firstChoice={firstChoice} onChoose={onChoose} />
          <OutcomeFields state={state} onChange={onChange} />
        </>
      ) : (
        <p className="text-sm">{t("overview.plan.restoreInfo")}</p>
      )}
    </fieldset>
  );
}

function PlanComposerStatus({
  composer: { state, pending, error, recoveryReason, blockedReason },
  canSubmit,
  onCancel,
}: {
  readonly composer: ComposerProps;
  readonly canSubmit: boolean;
  readonly onCancel: () => void;
}) {
  return (
    <>
      <ComposerMessages
        error={error}
        recoveryReason={recoveryReason}
        blockedReason={blockedReason}
      />
      <ComposerActions state={state} pending={pending} canSubmit={canSubmit} onCancel={onCancel} />
    </>
  );
}

function composerFormHandlers(composer: ComposerProps, requestClose: () => void) {
  const { pending, blockedReason, recoveryReason, onSubmit } = composer;
  const canSubmit = !pending && !blockedReason && !recoveryReason;
  return {
    canSubmit,
    handlers: {
      onSubmit: (event: SubmitEvent<HTMLFormElement>) => {
        event.preventDefault();
        if (canSubmit) onSubmit();
      },
      onKeyDown: (event: KeyboardEvent<HTMLFormElement>) => {
        handleComposerKey(event, composer, { requestClose, canSubmit });
      },
    },
  };
}

function PlanComposerForm({
  composer,
  firstChoice,
  requestClose,
}: {
  readonly composer: ComposerProps;
  readonly firstChoice: RefObject<HTMLButtonElement | null>;
  readonly requestClose: () => void;
}) {
  const t = useTranslations("leadRecords");
  const { state } = composer;
  const restore = state.mode === "restore";
  const title = restore ? t("overview.plan.restorePlan") : t("overview.plan.resolvePlan");
  const { canSubmit, handlers } = composerFormHandlers(composer, requestClose);
  return (
    <form
      aria-label={title}
      className="min-w-0 space-y-3 rounded-[var(--radius-sm)] border border-[var(--color-border-strong)] p-3"
      {...handlers}
    >
      <p className="break-words text-sm font-semibold">{title}</p>
      <p className="break-words text-sm [overflow-wrap:anywhere]">{state.item.text}</p>
      <PlanOutcomeFieldset composer={composer} firstChoice={firstChoice} />
      <PlanComposerStatus composer={composer} canSubmit={canSubmit} onCancel={requestClose} />
    </form>
  );
}

export function OverviewPlanComposer(props: ComposerProps): JSX.Element {
  const unloadGuardDialog = useInlineEditUnloadGuard(isPlanInputEdited(props.state), {
    keptInApp: true,
  });
  const firstChoice = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    firstChoice.current?.focus();
  }, []);
  const { state, pending, onCancel } = props;
  const { requestClose, discardDialog } = useDiscardGuard(
    isPlanInputEdited(state),
    onCancel,
    pending,
  );
  return (
    <>
      <PlanComposerForm composer={props} firstChoice={firstChoice} requestClose={requestClose} />
      {discardDialog}
      {unloadGuardDialog}
    </>
  );
}
