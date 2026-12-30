import type { JSX } from "react";

import { useTranslations } from "../../../../../../i18n/provider";
import { usePhone } from "../../../../../../shared/hooks/viewport/use-phone";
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

function PromotionNames({ promotions }: { readonly promotions: readonly SubmitPromotion[] }) {
  return (
    <ul className="list-disc pl-5">
      {promotions.map((status) => (
        <li key={status.id}>{status.label}</li>
      ))}
    </ul>
  );
}

function PromotionList({ promotions }: { readonly promotions: readonly SubmitPromotion[] }) {
  const t = useTranslations("leadHeader");
  // The names of every stage push the buttons off a phone: it folds them under the hint.
  if (usePhone())
    return (
      <details className="mt-3 text-sm">
        <summary className="min-h-11 content-center">
          {t("confirmDialog.promotionsHint")} ({promotions.length})
        </summary>
        <PromotionNames promotions={promotions} />
      </details>
    );
  return (
    <div className="mt-3 space-y-2 text-sm">
      <p>{t("confirmDialog.promotionsHint")}</p>
      <PromotionNames promotions={promotions} />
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

function SubmitDetails({ promotions, unsetOwnStageCount }: SubmitConfirmDialogProps) {
  if (!promotions?.length) return <UnsetStageWarning count={unsetOwnStageCount} />;
  return <PromotionList promotions={promotions} />;
}

// Resolve at close time because submission can replace the draft header.
const reportHeading = {
  get current() {
    return document.querySelector<HTMLElement>("[data-report-heading]");
  },
};

function SubmitConfirmDialog(props: SubmitConfirmDialogProps) {
  const t = useTranslations("leadHeader");
  // Every promotion is an unset status, an own stage as much as a product.
  const hasUnsetStatuses = Boolean(props.promotions?.length);
  return (
    <ConfirmationDialog
      restoreFocusFallbackRef={reportHeading}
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
      <SubmitDetails {...props} />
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
