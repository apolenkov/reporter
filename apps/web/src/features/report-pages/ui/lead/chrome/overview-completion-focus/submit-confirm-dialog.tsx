import { Button } from "@weeklyreport/ui/components/ui/button";
import { type JSX, useRef } from "react";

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
    <div className="mt-3 space-y-1 text-sm">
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

function SubmitConfirmDialog({
  counts,
  unsetOwnStageCount,
  promotions,
  submitPending,
  onConfirm,
  onCancel,
}: {
  readonly counts: SubmitConfirmCounts;
  readonly unsetOwnStageCount: number;
  readonly promotions?: readonly SubmitPromotion[] | undefined;
  readonly submitPending: boolean;
  readonly onConfirm: () => void;
  readonly onCancel: () => void;
}) {
  const t = useTranslations("leadHeader");
  const statusTarget = useRef<HTMLElement | null>(null);
  const setStatusesRef = useRef<HTMLButtonElement>(null);
  // Every promotion is an unset status, an own stage as much as a product.
  const hasUnsetStatuses = Boolean(promotions?.length);
  return (
    <ConfirmationDialog
      restoreFocusRef={statusTarget}
      initialFocusRef={hasUnsetStatuses ? setStatusesRef : undefined}
      confirmVariant={hasUnsetStatuses ? "outline" : undefined}
      open
      onClose={onCancel}
      onConfirm={onConfirm}
      title={t("confirmDialog.title")}
      description={t("confirmDialog.description")}
      confirmLabel={
        promotions?.length ? t("confirmDialog.confirmPromote") : t("confirmDialog.confirm")
      }
      pendingLabel={t("confirmDialog.pending")}
      isPending={submitPending}
    >
      <SubmitCountList counts={counts} />
      {promotions?.length ? (
        <div className="mt-3 space-y-2 text-sm">
          <p>{t("confirmDialog.promotionsHint")}</p>
          <ul className="list-disc pl-5">
            {promotions.map((status) => (
              <li key={status.id}>{status.label}</li>
            ))}
          </ul>
          <Button
            ref={setStatusesRef}
            type="button"
            size="touch"
            disabled={submitPending}
            onClick={() => {
              // The guided screen mounts the editor on another step.
              requestJumpTarget(STATUS_EDITOR_TARGET);
              const panel = document.getElementById(STATUS_EDITOR_TARGET);
              if (panel instanceof HTMLDetailsElement) {
                panel.open = true;
                statusTarget.current = panel.querySelector("summary");
              } else {
                const heading = document.querySelector<HTMLButtonElement>(
                  '[data-testid="lead-section-product-status"] h2 button',
                );
                if (heading?.getAttribute("aria-expanded") === "false") heading.click();
                statusTarget.current = heading;
              }
              onCancel();
            }}
          >
            {t("confirmDialog.setStatusesFirst")}
          </Button>
        </div>
      ) : (
        <UnsetStageWarning count={unsetOwnStageCount} />
      )}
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
