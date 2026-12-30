"use client";

import { type Context, createContext, type JSX, type ReactNode, useContext, useState } from "react";

import { UnitCollapseContext, type UnitCollapseValue } from "./collapse/unit-collapse-context";

/** How the unit cards are laid out: the established one, or the lead's week page. */
export type OverviewLayout = "classic" | "week-page";

export const OverviewLayoutContext: Context<OverviewLayout> =
  createContext<OverviewLayout>("classic");

export function useOverviewLayout(): OverviewLayout {
  return useContext(OverviewLayoutContext);
}

/** Preview folds are local to this visit. Folding a preview never changes the draft. */
export function usePreviewFolds(): UnitCollapseValue {
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(() => new Set());
  return { collapsed, setCollapsed };
}

interface WeekPageCardsProps {
  readonly children: ReactNode;
  readonly folds: UnitCollapseValue;
}

export function WeekPageCards({ children, folds }: WeekPageCardsProps): JSX.Element {
  return (
    <OverviewLayoutContext.Provider value="week-page">
      <UnitCollapseContext.Provider value={folds}>
        <div data-overview-variant="week-page" className="@container/overview min-w-0">
          {children}
        </div>
      </UnitCollapseContext.Provider>
    </OverviewLayoutContext.Provider>
  );
}
