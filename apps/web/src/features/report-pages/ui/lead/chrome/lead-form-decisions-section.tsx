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

// Decisions use their own change handler outside the bridge; risk coverage only
// contributes a one-way display floor to product stages.
export function LeadFormDecisionsSection({
  viewModel,
  actions,
  groupExpanded,
  summaryOnly,
  stagesForProduct,
}: LeadFormDecisionsSectionProps): JSX.Element {
  const t = useTranslations("leadHeader");
  const {
    activityOptions,
    currentUser,
    decisions,
    isReadOnly,
    products,
    publishedLockedDecisionIds,
  } = viewModel;
  return (
    <AccordionSection
      groupExpanded={groupExpanded}
      testId="lead-section-decisions"
      icon={<ChatIcon />}
      title={t("toolbar.decisions")}
      titleColor="var(--color-brand-accent)"
      badge={`${decisions.length}`}
      badgeStyle={{
        background: "var(--color-success)",
        color: "var(--color-brand-accent)",
      }}
      subtitle={t("toolbar.decisionsSubtitle")}
      actions={
        !isReadOnly && !summaryOnly ? (
          <LeadFormAddButton onClick={actions.addDecision}>
            {t("toolbar.addDecision")}
          </LeadFormAddButton>
        ) : null
      }
    >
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
    </AccordionSection>
  );
}
