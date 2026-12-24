"use client";

import type { ComponentProps } from "react";
import type { JSX } from "react";

import { useTranslations } from "../../../../../../i18n/provider";
import { AccordionSection } from "../../../../../../shared/ui/report-shell/accordion-section";
import { CurrentWeekSection } from "../../../../../period";
import type { KanbanItem, LeadFormLoadedViewModel } from "../../../../../report-sections";
import { NextWeekSection } from "../../../../../report-sections";
import { UnifiedActivitySection } from "../../../../../report-sections";
import { addItemAction } from "../lead-form-add-item-button";
import { CalendarIcon, NextWeekIcon } from "./lead-form-icons";

export interface LeadFormItemSectionsActions {
  readonly onCurrentWeekItemsChange: (items: readonly KanbanItem[]) => void;
  readonly onNextWeekItemsChange: (items: readonly KanbanItem[]) => void;
  readonly onMarkComplete: (itemId: string) => void;
  readonly onMoveToNextWeek: (itemId: string) => void;
  readonly onMoveToCurrentWeek: (itemId: string) => void;
  readonly onPauseItem: (itemId: string, reason: string) => void;
  readonly addCurrentWeekItem: () => void;
  readonly addNextWeekItem: () => void;
  readonly currentWeekAddSignal: number;
  readonly nextWeekAddSignal: number;
}

type StagesForProduct = ComponentProps<typeof CurrentWeekSection>["stagesForProduct"];

interface LeadFormItemSectionsProps {
  readonly viewModel: LeadFormLoadedViewModel;
  readonly actions: LeadFormItemSectionsActions;
  readonly groupExpanded: boolean;
  readonly unifiedView: boolean;
  readonly stagesForProduct: StagesForProduct;
}

// Each branch below renders the same view model; only the layout differs.
type WeekSectionProps = Omit<LeadFormItemSectionsProps, "unifiedView">;

const ITEMS_COUNT_KEY = "header.itemsCount" as const;

type WeekListProps = Omit<WeekSectionProps, "groupExpanded">;

function UnifiedActivityList({ viewModel, actions, stagesForProduct }: WeekListProps) {
  return (
    <UnifiedActivitySection
      entries={viewModel.unifiedEntries}
      risks={viewModel.risks}
      readOnly={viewModel.isReadOnly}
      onWeekItemsChange={(week, items) => {
        if (week === "current") actions.onCurrentWeekItemsChange(items);
        else actions.onNextWeekItemsChange(items);
      }}
      currentUserName={viewModel.currentUser.name}
      products={viewModel.products}
      activities={viewModel.activityOptions}
      stagesForProduct={stagesForProduct}
      ownPeriodRanks={viewModel.ownPeriodRanks}
      addSignal={actions.currentWeekAddSignal}
      publishedLockedIds={viewModel.publishedLockedItemIds}
      onMarkComplete={actions.onMarkComplete}
      onMoveToNextWeek={actions.onMoveToNextWeek}
    />
  );
}

function UnifiedActivityAccordion(props: WeekSectionProps) {
  const { viewModel, actions, groupExpanded } = props;
  const t = useTranslations("leadHeader");
  const { activityOptions, currentWeekItems, nextWeekItems, isReadOnly, products } = viewModel;
  return (
    <AccordionSection
      groupExpanded={groupExpanded}
      testId="lead-section-unified"
      icon={<CalendarIcon />}
      title={t("header.sectionActivityTitle")}
      badge={t(ITEMS_COUNT_KEY, { count: currentWeekItems.length + nextWeekItems.length })}
      subtitle={
        isReadOnly
          ? t("header.sectionActivitySubtitleReadOnly")
          : t("header.sectionActivitySubtitleEditable")
      }
      actions={addItemAction(isReadOnly, actions.addCurrentWeekItem, {
        products,
        activities: activityOptions,
      })}
    >
      <UnifiedActivityList {...props} />
    </AccordionSection>
  );
}

function CurrentWeekList({ viewModel, actions, stagesForProduct }: WeekListProps) {
  return (
    <CurrentWeekSection
      items={viewModel.currentWeekItems}
      risks={viewModel.risks}
      readOnly={viewModel.isReadOnly}
      onItemsChange={actions.onCurrentWeekItemsChange}
      currentUserName={viewModel.currentUser.name}
      products={viewModel.products}
      activities={viewModel.activityOptions}
      stagesForProduct={stagesForProduct}
      ownPeriodRanks={viewModel.ownPeriodRanks}
      addSignal={actions.currentWeekAddSignal}
      publishedLockedIds={viewModel.publishedLockedItemIds}
      onMarkComplete={actions.onMarkComplete}
      onMoveToNextWeek={actions.onMoveToNextWeek}
      onPauseItem={actions.onPauseItem}
    />
  );
}

function CurrentWeekAccordion(props: WeekSectionProps) {
  const { viewModel, actions, groupExpanded } = props;
  const t = useTranslations("leadHeader");
  const { activityOptions, currentWeekItems, isReadOnly, products } = viewModel;
  return (
    <AccordionSection
      groupExpanded={groupExpanded}
      testId="lead-section-current-week"
      icon={<CalendarIcon />}
      title={t("header.sectionCurrentWeekTitle")}
      badge={t(ITEMS_COUNT_KEY, { count: currentWeekItems.length })}
      subtitle={t("header.sectionCurrentWeekSubtitle")}
      actions={addItemAction(isReadOnly, actions.addCurrentWeekItem, {
        products,
        activities: activityOptions,
      })}
    >
      <CurrentWeekList {...props} />
    </AccordionSection>
  );
}

function NextWeekList({ viewModel, actions, stagesForProduct }: WeekListProps) {
  return (
    <NextWeekSection
      items={viewModel.nextWeekItems}
      risks={viewModel.risks}
      readOnly={viewModel.isReadOnly}
      onItemsChange={actions.onNextWeekItemsChange}
      currentUserName={viewModel.currentUser.name}
      products={viewModel.products}
      activities={viewModel.activityOptions}
      stagesForProduct={stagesForProduct}
      ownPeriodRanks={viewModel.ownPeriodRanks}
      addSignal={actions.nextWeekAddSignal}
      publishedLockedIds={viewModel.publishedLockedItemIds}
      onMoveToCurrentWeek={actions.onMoveToCurrentWeek}
    />
  );
}

function NextWeekAccordion(props: WeekSectionProps) {
  const { viewModel, actions, groupExpanded } = props;
  const t = useTranslations("leadHeader");
  const { activityOptions, nextWeekItems, isReadOnly, products } = viewModel;
  return (
    <AccordionSection
      groupExpanded={groupExpanded}
      testId="lead-section-next-week"
      icon={<NextWeekIcon />}
      title={t("header.sectionNextWeekTitle")}
      badge={t(ITEMS_COUNT_KEY, { count: nextWeekItems.length })}
      subtitle={t("header.sectionNextWeekSubtitle")}
      actions={addItemAction(isReadOnly, actions.addNextWeekItem, {
        products,
        activities: activityOptions,
      })}
    >
      <NextWeekList {...props} />
    </AccordionSection>
  );
}

export function LeadFormItemSections({
  unifiedView,
  ...sectionProps
}: LeadFormItemSectionsProps): JSX.Element {
  if (unifiedView) {
    return <UnifiedActivityAccordion {...sectionProps} />;
  }
  return (
    <>
      <CurrentWeekAccordion {...sectionProps} />
      <NextWeekAccordion {...sectionProps} />
    </>
  );
}
