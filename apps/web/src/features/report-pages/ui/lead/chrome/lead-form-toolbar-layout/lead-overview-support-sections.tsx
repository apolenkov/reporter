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

function OverviewRisksSummary({
  viewModel,
  actions,
  groupExpanded,
  readOnly,
}: Pick<LeadOverviewSupportSectionsProps, "viewModel" | "actions" | "groupExpanded"> & {
  readonly readOnly: boolean;
}) {
  return (
    <RisksAccordion
      summaryOnly
      groupExpanded={groupExpanded}
      openSignal={risksOpenSignal(actions)}
      riskCount={viewModel.risks.length}
      productCount={viewModel.products.length}
      activityCount={viewModel.activityOptions.length}
      readOnly={readOnly}
      onAddRisk={actions.addRisk}
    />
  );
}

interface OverviewRisksBridgeProps extends Omit<
  LeadOverviewSupportSectionsProps,
  "serverSection" | "pendingInput"
> {
  readonly readOnly: boolean;
  readonly stagesForProduct: StagesForProduct;
}

function OverviewRisksBridge(props: OverviewRisksBridgeProps) {
  const { viewModel, actions, draftSection, readOnly } = props;
  return (
    <LeadFormSyncBridge.Provider
      products={viewModel.products}
      activities={viewModel.activityOptions}
      risks={viewModel.ownRisks}
      onProductsChange={actions.onProductsChange}
      onRisksChange={actions.onRisksChange}
      readOnly={readOnly}
      stagesForProduct={props.stagesForProduct}
      {...(draftSection.authorName ? { sectionAuthorName: draftSection.authorName } : {})}
      risksAddSignal={actions.risksAddSignal}
      crossAuthors={props.crossAuthorEntries}
      visibilityMode={props.visibilityHydrated ? props.recordVisibility : "everyone"}
      displayRisks={viewModel.risks}
      externalRiskPrefill={actions.riskPrefill}
    >
      {!readOnly && <OverviewStatusEditor viewModel={viewModel} actions={actions} />}
      <OverviewRisksSummary
        viewModel={viewModel}
        actions={actions}
        groupExpanded={props.groupExpanded}
        readOnly={readOnly}
      />
    </LeadFormSyncBridge.Provider>
  );
}

function useStagesForProduct(draftSection: ReportSectionReadModel): StagesForProduct {
  return useCallback<StagesForProduct>(
    (productId) => ownedStagesForProject(draftSection, productId),
    [draftSection],
  );
}

// Overview parity surface: risks, decisions and reviewer feedback
// reuse the existing draft coordinator. Current/Next item sections deliberately
// stay with the Overview row composer and are never rendered here.
export function LeadOverviewSupportSections({
  serverSection,
  pendingInput,
  ...sections
}: LeadOverviewSupportSectionsProps): JSX.Element {
  const { viewModel, actions, groupExpanded } = sections;
  const readOnly = viewModel.isReadOnly || pendingInput;
  const stagesForProduct = useStagesForProduct(sections.draftSection);
  const decisionsViewModel =
    pendingInput && !viewModel.isReadOnly ? { ...viewModel, isReadOnly: true } : viewModel;
  return (
    <div
      className="min-w-0 space-y-2"
      data-testid="lead-overview-support-sections"
      data-feedback-anchor="lead-overview-support-sections"
    >
      <LeadOverviewReviewFeedback section={serverSection} placement="support" />
      <OverviewRisksBridge {...sections} readOnly={readOnly} stagesForProduct={stagesForProduct} />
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
