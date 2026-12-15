import { type JSX, useRef } from "react";

import { pluralize } from "../../../../../../shared/lib/format/pluralize";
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

const SUBMIT_COUNT_LABELS: readonly {
  readonly key: keyof SubmitConfirmCounts;
  readonly singular: string;
  readonly plural: string;
}[] = [
  {
    key: "currentWeekItems",
    singular: "current week item",
    plural: "current week items",
  },
  {
    key: "nextWeekItems",
    singular: "next week item",
    plural: "next week items",
  },
  { key: "risks", singular: "risk", plural: "risks" },
  { key: "decisions", singular: "decision", plural: "decisions" },
];

function SubmitCountList({ counts }: { readonly counts: SubmitConfirmCounts }) {
  return (
    <div className="mt-3 space-y-1 text-sm">
      {SUBMIT_COUNT_LABELS.map(({ key, singular, plural }) => (
        <div key={key} className="flex items-center gap-2">
          <span className="font-medium">{counts[key]}</span>
          <span className="text-[var(--color-muted-foreground)]">
            {pluralize(counts[key], singular, plural)}
          </span>
        </div>
      ))}
    </div>
  );
}

// Unset own stages are promoted to On Track on submit; say so before the fact.
function UnsetStageWarning({ count }: { readonly count: number }) {
  if (count <= 0) return null;
  return (
    <p className="mt-3 text-sm text-[var(--color-muted-foreground)]">
      {count} stage{count === 1 ? "" : "s"} not set — they will be marked On Track.
    </p>
  );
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
  readonly promotions?: readonly { id: string; label: string }[] | undefined;
  readonly submitPending: boolean;
  readonly onConfirm: () => void;
  readonly onCancel: () => void;
}) {
  const statusTarget = useRef<HTMLElement | null>(null);
  return (
    <ConfirmationDialog
      restoreFocusRef={statusTarget}
      open
      onClose={onCancel}
      onConfirm={onConfirm}
      title="Confirm submission"
      description="Your report will be locked and visible to the group head. To change it later, request a reopen."
      confirmLabel={promotions?.length ? "Submit, mark these On Track" : "Submit"}
      pendingLabel="Submitting…"
      isPending={submitPending}
    >
      <SubmitCountList counts={counts} />
      {promotions?.length ? (
        <div className="mt-3 space-y-2 text-sm">
          <p>These unset statuses will be marked On Track.</p>
          <ul className="list-disc pl-5">
            {promotions.map((status) => (
              <li key={status.id}>{status.label}</li>
            ))}
          </ul>
          <button
            type="button"
            disabled={submitPending}
            className="min-h-11 rounded-md border px-3 font-semibold"
            onClick={() => {
              const panel = document.getElementById("overview-status-editor");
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
            Set statuses first
          </button>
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
  readonly promotions?: readonly { id: string; label: string }[] | undefined;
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
