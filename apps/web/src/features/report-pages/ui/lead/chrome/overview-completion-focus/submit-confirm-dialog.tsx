import { Button } from "@weeklyreport/ui/components/ui/button";
import { type JSX, type RefObject, useRef } from "react";

import { useTranslations } from "../../../../../../i18n/provider";
import {
  requestJumpTarget,
  STATUS_EDITOR_TARGET,
} from "../../../../../../shared/lib/keyboard/keyboard-events";
import { ConfirmationDialog } from "../../../../../../shared/ui/dialogs/confirmation-dialog";
import type { LeadFormLoadedViewModel } from "../../../../../report-sections";
import type { LeadFormDialogsWriteActions } from "../lead-form-dialogs/lead-form-dialogs";

// The submit summary counts the lead's OWN records only — it reflects what will
// actually be submitted, never the foreign read-only records merged in for the
// Everyone lens.
interface SubmitConfirmCounts {
  readonly currentWeekItems: number;
  readonly nextWeekItems: number;
  readonly risks: number;
  readonly decisions: number;
}

const SUBMIT_COUNT_KEYS: readonly (keyof SubmitConfirmCounts)[] = [
  "currentWeekItems",
  "nextWeekItems",
  "risks",
  "decisions",
];

function SubmitCountList({ counts }: { readonly counts: SubmitConfirmCounts }) {
  const t = useTranslations("leadHeader");
  const labels: Readonly<Record<keyof SubmitConfirmCounts, string>> = {
    currentWeekItems: t("confirmDialog.currentWeekItems", { count: counts.currentWeekItems }),
    nextWeekItems: t("confirmDialog.nextWeekItems", { count: counts.nextWeekItems }),
    risks: t("confirmDialog.risks", { count: counts.risks }),
    decisions: t("confirmDialog.decisions", { count: counts.decisions }),
  };
  return (
    <div className="mt-3 space-y-2 text-sm">
      {SUBMIT_COUNT_KEYS.map((key) => (
        <div key={key} className="flex items-center gap-2">
          <span className="font-medium">{counts[key]}</span>
          <span className="text-[var(--color-muted-foreground)]">{labels[key]}</span>
        </div>
      ))}
    </div>
  );
}

// Unset own stages are promoted to On Track on submit; say so before the fact.
function UnsetStageWarning({ count }: { readonly count: number }) {
  const t = useTranslations("leadHeader");
  if (count <= 0) return null;
  return (
    <p className="mt-3 text-sm text-[var(--color-muted-foreground)]">
      {t("confirmDialog.unsetStages", { count })}
    </p>
  );
}

interface SubmitPromotion {
  readonly id: string;
  readonly label: string;
  readonly kind: "product" | "activity" | "stage";
}

// Opens the status editor and returns the element that should get focus back.
function openStatusEditor(): HTMLElement | null {
  // The guided screen mounts the editor on another step.
  requestJumpTarget(STATUS_EDITOR_TARGET);
  const panel = document.querySelector("details[data-unit-status]");
  if (panel instanceof HTMLDetailsElement) {
    panel.open = true;
    return panel.querySelector("summary");
  }
  const heading = document.querySelector<HTMLButtonElement>(
    '[data-testid="lead-section-product-status"] h2 button',
  );
  if (heading?.getAttribute("aria-expanded") === "false") heading.click();
  return heading;
}

interface PromotionListProps {
  readonly promotions: readonly SubmitPromotion[];
  readonly buttonRef: RefObject<HTMLButtonElement | null>;
  readonly disabled: boolean;
  readonly onSetStatuses: () => void;
}

function PromotionList({ promotions, buttonRef, disabled, onSetStatuses }: PromotionListProps) {
  const t = useTranslations("leadHeader");
  return (
    <div className="mt-3 space-y-2 text-sm">
      <p>{t("confirmDialog.promotionsHint")}</p>
      <ul className="list-disc pl-5">
        {promotions.map((status) => (
          <li key={status.id}>{status.label}</li>
        ))}
      </ul>
      <Button
        ref={buttonRef}
        type="button"
        size="touch"
        disabled={disabled}
        onClick={onSetStatuses}
      >
        {t("confirmDialog.setStatusesFirst")}
      </Button>
    </div>
  );
}

interface SubmitConfirmDialogProps {
  readonly counts: SubmitConfirmCounts;
  readonly unsetOwnStageCount: number;
  readonly promotions?: readonly SubmitPromotion[] | undefined;
  readonly submitPending: boolean;
  readonly onConfirm: () => void;
  readonly onCancel: () => void;
}

function SubmitDetails({
  promotions,
  unsetOwnStageCount,
  submitPending,
  buttonRef,
  onSetStatuses,
}: SubmitConfirmDialogProps & Pick<PromotionListProps, "buttonRef" | "onSetStatuses">) {
  if (!promotions?.length) return <UnsetStageWarning count={unsetOwnStageCount} />;
  return (
    <PromotionList
      promotions={promotions}
      buttonRef={buttonRef}
      disabled={submitPending}
      onSetStatuses={onSetStatuses}
    />
  );
}

// Resolve at close time because submission can replace the draft header.
const reportHeading = {
  get current() {
    return document.querySelector<HTMLElement>("[data-report-heading]");
  },
};

function SubmitConfirmDialog(props: SubmitConfirmDialogProps) {
  const t = useTranslations("leadHeader");
  const statusTarget = useRef<HTMLElement | null>(null);
  const setStatusesRef = useRef<HTMLButtonElement>(null);
  // Every promotion is an unset status, an own stage as much as a product.
  const hasUnsetStatuses = Boolean(props.promotions?.length);
  const setStatuses = () => {
    statusTarget.current = openStatusEditor();
    props.onCancel();
  };
  return (
    <ConfirmationDialog
      restoreFocusRef={statusTarget}
      restoreFocusFallbackRef={reportHeading}
      initialFocusRef={hasUnsetStatuses ? setStatusesRef : undefined}
      confirmVariant={hasUnsetStatuses ? "outline" : undefined}
      open
      onClose={props.onCancel}
      onConfirm={props.onConfirm}
      title={t("confirmDialog.title")}
      description={t("confirmDialog.description")}
      confirmLabel={t(hasUnsetStatuses ? "confirmDialog.confirmPromote" : "confirmDialog.confirm")}
      pendingLabel={t("confirmDialog.pending")}
      isPending={props.submitPending}
    >
      <SubmitCountList counts={props.counts} />
      <SubmitDetails {...props} buttonRef={setStatusesRef} onSetStatuses={setStatuses} />
    </ConfirmationDialog>
  );
}
export function SubmitConfirmDialogHost({
  viewModel,
  writeActions,
  unsetOwnStageCount,
  promotions,
}: {
  readonly viewModel: LeadFormLoadedViewModel;
  readonly writeActions: LeadFormDialogsWriteActions;
  readonly unsetOwnStageCount: number;
  readonly promotions?: readonly SubmitPromotion[] | undefined;
}): JSX.Element | null {
  if (!writeActions.showSubmitConfirm) return null;
  return (
    <SubmitConfirmDialog
      counts={{
        currentWeekItems: viewModel.ownCurrentWeekItems.length,
        nextWeekItems: viewModel.ownNextWeekItems.length,
        risks: viewModel.ownRisks.length,
        decisions: viewModel.ownDecisions.length,
      }}
      unsetOwnStageCount={unsetOwnStageCount}
      promotions={promotions}
      submitPending={writeActions.submitPending}
      onConfirm={writeActions.handleConfirmSubmit}
      onCancel={writeActions.cancelSubmit}
    />
  );
}
