"use client";

import type { JSX } from "react";

import { useTranslations } from "../../../../../i18n/provider";
import { AccordionSection } from "../../../../../shared/ui/report-shell/accordion-section";
import { DecisionsSection } from "../../../../period";
import type { DecisionEntry, LeadFormLoadedViewModel } from "../../../../report-sections";
import type { StagesForProduct } from "../bridges/lead-form-sync-bridge";
import { LeadFormAddButton } from "./lead-form-add-button";
import { ChatIcon } from "./lead-form-dialogs/lead-form-icons";
import type { DecisionSeed } from "./overview-completion-focus/use-lead-form-add-signals";

export interface LeadFormDecisionsActions {
  readonly onDecisionsChange: (next: readonly DecisionEntry[]) => void;
  readonly addDecision: () => void;
  readonly decisionsAddSignal: number;
  readonly decisionSeed: DecisionSeed | null;
  readonly addDecisionFor: (seed: DecisionSeed) => void;
}

interface LeadFormDecisionsSectionProps {
  readonly summaryOnly?: boolean | undefined;
  readonly viewModel: LeadFormLoadedViewModel;
  readonly actions: LeadFormDecisionsActions;
  readonly groupExpanded: boolean;
  readonly stagesForProduct: StagesForProduct;
}

const DECISIONS_BADGE_STYLE = {
  background: "var(--color-success)",
  color: "var(--color-brand-accent)",
};

function AddDecisionButton({ onClick }: { readonly onClick: () => void }) {
  const t = useTranslations("leadHeader");
  return <LeadFormAddButton onClick={onClick}>{t("toolbar.addDecision")}</LeadFormAddButton>;
}

function DecisionRecords({
  viewModel,
  actions,
  summaryOnly,
  stagesForProduct,
}: Omit<LeadFormDecisionsSectionProps, "groupExpanded">) {
  const { activityOptions, currentUser, decisions, isReadOnly } = viewModel;
  const { products, publishedLockedDecisionIds } = viewModel;
  return (
    <DecisionsSection
      summaryOnly={summaryOnly}
      decisions={decisions}
      readOnly={isReadOnly}
      onChange={actions.onDecisionsChange}
      currentUserName={currentUser.name}
      stagesForProduct={stagesForProduct}
      products={products}
      activities={activityOptions}
      defaultProductId={actions.decisionSeed ? actions.decisionSeed.productId : products[0]?.id}
      defaultActivityId={actions.decisionSeed?.activityId}
      addSignal={actions.decisionsAddSignal}
      publishedLockedIds={publishedLockedDecisionIds}
      unfinishedAllowed
    />
  );
}

// Decisions use their own change handler outside the bridge; risk coverage only
// contributes a one-way display floor to product stages.
export function LeadFormDecisionsSection({
  groupExpanded,
  ...records
}: LeadFormDecisionsSectionProps): JSX.Element {
  const t = useTranslations("leadHeader");
  const { viewModel, actions, summaryOnly } = records;
  const showAdd = !viewModel.isReadOnly && !summaryOnly;
  return (
    <AccordionSection
      groupExpanded={groupExpanded}
      testId="lead-section-decisions"
      icon={<ChatIcon />}
      title={t("toolbar.decisions")}
      titleColor="var(--color-brand-accent)"
      badge={`${viewModel.decisions.length}`}
      badgeStyle={DECISIONS_BADGE_STYLE}
      subtitle={t("toolbar.decisionsSubtitle")}
      actions={showAdd ? <AddDecisionButton onClick={actions.addDecision} /> : null}
    >
      <DecisionRecords {...records} />
    </AccordionSection>
  );
}
