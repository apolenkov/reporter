import type { JSX } from "react";

import { ActivityStatusPills } from "../../../../../period";
import type {
  StatusOverviewRecordTarget,
  StatusOverviewUnit,
} from "../../../../../report-sections";
import { LeadFormSyncBridge } from "../../bridges/lead-form-sync-bridge";
import type { ReadyEditor } from "../../shell/use-open-work-register/use-overview-controller";

type AddRecord = (target: StatusOverviewRecordTarget) => void;

export function unitStatusEditor(editor: ReadyEditor, add: AddRecord) {
  const { viewModel, draftActions } = editor.view;
  return (unit: StatusOverviewUnit): JSX.Element | null => {
    if (unit.historical) return null;
    if (unit.kind === "activity") {
      const card = viewModel.activityCards.find((entry) => entry.activityId === unit.id);
      if (!card) return null;
      return (
        <ActivityStatusPills
          card={card}
          readOnly={false}
          onStatusChange={draftActions.onActivityStatusChange}
          onRaiseRequiresRisk={(unitId, severity) => {
            add({ kind: "risk", unitKind: "activity", unitId, severity });
          }}
        />
      );
    }
    return productEditor(editor, unit.id);
  };
}
function productEditor(editor: ReadyEditor, id: string): JSX.Element | null {
  const { viewModel, draftActions, data } = editor.view;
  if (!viewModel.products.some((product) => product.id === id)) return null;
  return (
    <LeadFormSyncBridge.Provider
      products={viewModel.products}
      risks={viewModel.ownRisks}
      onProductsChange={draftActions.onProductsChange}
      onRisksChange={draftActions.onRisksChange}
      displayRisks={viewModel.risks}
      crossAuthors={data.crossAuthors}
      visibilityMode={data.visibilityHydrated ? data.recordVisibility : "everyone"}
    >
      <LeadFormSyncBridge.Pipeline productId={id} />
    </LeadFormSyncBridge.Provider>
  );
}
