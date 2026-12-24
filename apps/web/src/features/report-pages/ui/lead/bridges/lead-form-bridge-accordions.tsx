"use client";

import type { ReportSectionReadModel, TrafficLightStatus } from "@weeklyreport/shared";
import type { JSX } from "react";

import { useTranslations } from "../../../../../i18n/provider";
import {
  type AccordionOpenSignal,
  AccordionSection,
} from "../../../../../shared/ui/report-shell/accordion-section";
import { ActivityStatusSection } from "../../../../period";
import type { LeadActivityCard, LeadFormLoadedViewModel } from "../../../../report-sections";
import { LeadFormAddButton } from "../chrome/lead-form-add-button";
import { AlertIcon, GridIcon } from "../chrome/lead-form-dialogs/lead-form-icons";
import {
  LeadFormItemSections,
  type LeadFormItemSectionsActions,
} from "../chrome/lead-form-dialogs/lead-form-item-sections";
import {
  LeadFormSyncBridge,
  type RiskPrefillRequest,
  type StagesForProduct,
} from "./lead-form-sync-bridge";

export interface LeadFormBridgeAccordionsActions extends LeadFormItemSectionsActions {
  readonly onActivityStatusChange: (activityId: string, status: TrafficLightStatus) => void;
  readonly onActivityTitleChange: (activityId: string, titleOverride: string | null) => void;
  readonly onActivityDescriptionChange: (activityId: string, note: string | null) => void;
  readonly onActivityRaiseRequiresRisk: (
    activityId: string,
    severity: "at-risk" | "blocked",
  ) => void;
  readonly addRisk: () => void;
}

interface RisksOpenSignalActions {
  readonly risksAddSignal: number;
  readonly riskPrefill: RiskPrefillRequest | null;
}

// A new add or prefill counter reveals the collapsed Risks section: both
// channels open the same record dialog, so one signal covers them.
export const risksOpenSignal = (actions: RisksOpenSignalActions): string =>
  `${actions.risksAddSignal}:${actions.riskPrefill?.signal ?? 0}`;

function ProductStatusAccordion({
  groupExpanded,
  productCount,
}: {
  readonly groupExpanded: boolean;
  readonly productCount: number;
}) {
  const t = useTranslations("leadOverview");
  return (
    <AccordionSection
      groupExpanded={groupExpanded}
      testId="lead-section-product-status"
      icon={<GridIcon />}
      title={t("br.ps")}
      badge={t("br.ap", { count: productCount })}
      subtitle={t("br.pu")}
    >
      <LeadFormSyncBridge.Pipeline />
    </AccordionSection>
  );
}

interface ProjectActivitiesAccordionProps {
  readonly groupExpanded: boolean;
  readonly activities: LeadActivityCard[];
  readonly attachedCount: number;
  readonly readOnly: boolean;
  readonly onStatusChange: (activityId: string, status: TrafficLightStatus) => void;
  readonly onRaiseRequiresRisk: (activityId: string, severity: "at-risk" | "blocked") => void;
  readonly onTitleChange: (activityId: string, titleOverride: string | null) => void;
  readonly onDescriptionChange: (activityId: string, note: string | null) => void;
}

// Stage-less units beside products. Attachment is admin-provisioned, so the
// section offers no add control.
function ProjectActivitiesAccordion({
  groupExpanded,
  attachedCount,
  ...section
}: ProjectActivitiesAccordionProps) {
  const t = useTranslations("leadOverview");
  return (
    <AccordionSection
      groupExpanded={groupExpanded}
      testId="lead-section-activities"
      icon={<GridIcon />}
      title={t("sh.pa")}
      badge={t("br.aa", { count: attachedCount })}
      subtitle={t("br.as")}
    >
      <ActivityStatusSection {...section} />
    </AccordionSection>
  );
}

const RISK_BADGE_STYLE = {
  background: "var(--color-status-blocked-bg)",
  color: "var(--color-destructive)",
};

interface RiskAddProps {
  readonly productCount: number;
  readonly activityCount: number;
  readonly readOnly: boolean;
  readonly onAddRisk: () => void;
}

interface RisksAccordionProps extends RiskAddProps {
  readonly groupExpanded: boolean;
  readonly summaryOnly?: boolean | undefined;
  readonly openSignal?: AccordionOpenSignal;
  readonly riskCount: number;
}

function AddRiskButton({ productCount, activityCount, onAddRisk }: Omit<RiskAddProps, "readOnly">) {
  const t = useTranslations("leadOverview");
  return (
    <LeadFormAddButton
      onClick={onAddRisk}
      disabled={productCount + activityCount === 0}
      title={productCount + activityCount > 0 ? undefined : t("br.np")}
    >
      {t("br.ar")}
    </LeadFormAddButton>
  );
}

export function RisksAccordion({
  groupExpanded,
  summaryOnly,
  openSignal,
  riskCount,
  ...add
}: RisksAccordionProps): JSX.Element {
  const t = useTranslations("leadOverview");
  return (
    <AccordionSection
      groupExpanded={groupExpanded}
      openSignal={openSignal}
      testId="lead-section-risks"
      icon={<AlertIcon />}
      title={t("sh.rb")}
      titleColor="var(--color-destructive)"
      badge={`${riskCount}`}
      badgeStyle={riskCount > 0 ? RISK_BADGE_STYLE : undefined}
      subtitle={t("br.rs")}
      actions={!add.readOnly && !summaryOnly ? <AddRiskButton {...add} /> : null}
    >
      <LeadFormSyncBridge.Risks summaryOnly={summaryOnly} />
    </AccordionSection>
  );
}

interface LeadFormBridgeAccordionsProps {
  readonly viewModel: LeadFormLoadedViewModel;
  readonly actions: LeadFormBridgeAccordionsActions;
  readonly draftSection: ReportSectionReadModel;
  readonly groupExpanded: boolean;
  readonly risksOpenSignal: AccordionOpenSignal;
  readonly unifiedView: boolean;
  readonly stagesForProduct: StagesForProduct;
}

function BridgeStatusSections({
  viewModel,
  actions,
  draftSection,
  groupExpanded,
}: LeadFormBridgeAccordionsProps) {
  const { activityCards, isReadOnly, products } = viewModel;
  return (
    <>
      <ProductStatusAccordion groupExpanded={groupExpanded} productCount={products.length} />
      {draftSection.activities.length > 0 && (
        <ProjectActivitiesAccordion
          groupExpanded={groupExpanded}
          activities={activityCards}
          attachedCount={draftSection.activities.length}
          readOnly={isReadOnly}
          onStatusChange={actions.onActivityStatusChange}
          onRaiseRequiresRisk={actions.onActivityRaiseRequiresRisk}
          onTitleChange={actions.onActivityTitleChange}
          onDescriptionChange={actions.onActivityDescriptionChange}
        />
      )}
    </>
  );
}

function riskCounts({ activityOptions, isReadOnly, products, risks }: LeadFormLoadedViewModel) {
  return {
    riskCount: risks.length,
    productCount: products.length,
    activityCount: activityOptions.length,
    readOnly: isReadOnly,
  };
}

function BridgeRecordSections({
  viewModel,
  actions,
  groupExpanded,
  risksOpenSignal,
  unifiedView,
  stagesForProduct,
}: LeadFormBridgeAccordionsProps) {
  return (
    <>
      {/* Classic Current/Next two-section format by default; the opt-in
          unified by-state view when the org flag is on (a pure projection —
          physical Item.type is untouched). */}
      <LeadFormItemSections
        viewModel={viewModel}
        actions={actions}
        groupExpanded={groupExpanded}
        unifiedView={unifiedView}
        stagesForProduct={stagesForProduct}
      />
      <RisksAccordion
        groupExpanded={groupExpanded}
        openSignal={risksOpenSignal}
        {...riskCounts(viewModel)}
        onAddRisk={actions.addRisk}
      />
    </>
  );
}

export function LeadFormBridgeAccordions(props: LeadFormBridgeAccordionsProps): JSX.Element {
  return (
    <>
      <BridgeStatusSections {...props} />
      <BridgeRecordSections {...props} />
    </>
  );
}
