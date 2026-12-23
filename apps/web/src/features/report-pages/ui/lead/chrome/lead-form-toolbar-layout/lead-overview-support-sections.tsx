"use client";

import type { ReportSectionReadModel } from "@weeklyreport/shared";
import { type JSX, useCallback } from "react";

import { useTranslations } from "../../../../../../i18n/provider";
import { STATUS_EDITOR_TARGET } from "../../../../../../shared/lib/keyboard/keyboard-events";
import { ActivityStatusPills, type CrossAuthorEntry } from "../../../../../period";
import type {
  DraftPatch,
  LeadFormLoadedViewModel,
  RiskEntry,
} from "../../../../../report-sections";
import { ownedStagesForProject } from "../../../../../report-sections";
import type { RecordVisibility } from "../../../../../report-sections/client";
import {
  type LeadFormBridgeAccordionsActions,
  RisksAccordion,
  risksOpenSignal,
} from "../../bridges/lead-form-bridge-accordions";
import {
  LeadFormSyncBridge,
  type RiskPrefillRequest,
  type StagesForProduct,
} from "../../bridges/lead-form-sync-bridge";
import {
  type LeadFormDecisionsActions,
  LeadFormDecisionsSection,
} from "../lead-form-decisions-section";
import { LeadOverviewReviewFeedback } from "./lead-overview-review-feedback";

export interface LeadOverviewSupportActions
  extends
    LeadFormDecisionsActions,
    Pick<
      LeadFormBridgeAccordionsActions,
      "onActivityStatusChange" | "onActivityRaiseRequiresRisk"
    > {
  readonly onProductsChange: (
    next: Extract<DraftPatch, { readonly kind: "products" }>["products"],
  ) => void;
  readonly onRisksChange: (next: readonly RiskEntry[]) => void;
  readonly risksAddSignal: number;
  readonly riskPrefill: RiskPrefillRequest | null;
  readonly addRisk: () => void;
}

export interface LeadOverviewSupportSectionsProps {
  readonly viewModel: LeadFormLoadedViewModel;
  readonly actions: LeadOverviewSupportActions;
  readonly draftSection: ReportSectionReadModel;
  readonly serverSection: ReportSectionReadModel;
  readonly groupExpanded: boolean;
  readonly recordVisibility: RecordVisibility;
  readonly visibilityHydrated: boolean;
  readonly crossAuthorEntries: readonly CrossAuthorEntry[];
  readonly pendingInput: boolean;
}

function OverviewStatusEditor({
  viewModel,
  actions,
}: Pick<LeadOverviewSupportSectionsProps, "viewModel" | "actions">) {
  const t = useTranslations("leadHeader");
  return (
    <details id={STATUS_EDITOR_TARGET} className="rounded-md border bg-card px-4 py-2">
      <summary className="min-h-11 cursor-pointer content-center font-semibold">
        {t("toolbar.setStatuses")}
      </summary>
      <LeadFormSyncBridge.Pipeline />
      {viewModel.activityCards.map((card) => (
        <div
          key={card.activityId}
          className="flex flex-wrap items-center justify-between gap-2 py-2"
        >
          <span>{card.displayTitle}</span>
          <ActivityStatusPills
            card={card}
            readOnly={false}
            onStatusChange={actions.onActivityStatusChange}
            onRaiseRequiresRisk={actions.onActivityRaiseRequiresRisk}
          />
        </div>
      ))}
    </details>
  );
}

// Overview parity surface: risks, decisions and reviewer feedback
// reuse the existing draft coordinator. Current/Next item sections deliberately
// stay with the Overview row composer and are never rendered here.
export function LeadOverviewSupportSections({
  viewModel,
  actions,
  draftSection,
  serverSection,
  groupExpanded,
  recordVisibility,
  visibilityHydrated,
  crossAuthorEntries,
  pendingInput,
}: LeadOverviewSupportSectionsProps): JSX.Element {
  const supportReadOnly = viewModel.isReadOnly || pendingInput;
  const stagesForProduct = useCallback<StagesForProduct>(
    (productId) => ownedStagesForProject(draftSection, productId),
    [draftSection],
  );
  const risksSectionOpenSignal = risksOpenSignal(actions);
  const decisionsViewModel =
    pendingInput && !viewModel.isReadOnly ? { ...viewModel, isReadOnly: true } : viewModel;
  const { activityOptions, ownRisks, products, risks } = viewModel;

  return (
    <div
      className="min-w-0 space-y-2"
      data-testid="lead-overview-support-sections"
      data-feedback-anchor="lead-overview-support-sections"
    >
      <LeadOverviewReviewFeedback section={serverSection} placement="support" />
      <LeadFormSyncBridge.Provider
        products={products}
        activities={activityOptions}
        risks={ownRisks}
        onProductsChange={actions.onProductsChange}
        onRisksChange={actions.onRisksChange}
        readOnly={supportReadOnly}
        stagesForProduct={stagesForProduct}
        {...(draftSection.authorName ? { sectionAuthorName: draftSection.authorName } : {})}
        risksAddSignal={actions.risksAddSignal}
        crossAuthors={crossAuthorEntries}
        visibilityMode={visibilityHydrated ? recordVisibility : "everyone"}
        displayRisks={risks}
        externalRiskPrefill={actions.riskPrefill}
      >
        {!supportReadOnly && <OverviewStatusEditor viewModel={viewModel} actions={actions} />}
        <RisksAccordion
          summaryOnly
          groupExpanded={groupExpanded}
          openSignal={risksSectionOpenSignal}
          riskCount={risks.length}
          productCount={products.length}
          activityCount={activityOptions.length}
          readOnly={supportReadOnly}
          onAddRisk={actions.addRisk}
        />
      </LeadFormSyncBridge.Provider>
      <LeadFormDecisionsSection
        summaryOnly
        viewModel={decisionsViewModel}
        actions={actions}
        groupExpanded={groupExpanded}
        stagesForProduct={stagesForProduct}
      />
    </div>
  );
}
