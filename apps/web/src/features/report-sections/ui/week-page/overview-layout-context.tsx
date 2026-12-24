"use client";

import { type Context, createContext, type JSX, type ReactNode, useContext } from "react";

/** How the unit cards are laid out: the established one, or the lead's week page. */
export type OverviewLayout = "classic" | "week-page";

export const OverviewLayoutContext: Context<OverviewLayout> =
  createContext<OverviewLayout>("classic");

export function useOverviewLayout(): OverviewLayout {
  return useContext(OverviewLayoutContext);
}

/** Unit cards outside the overview grid, drawn like the ones the lead fills in. */
export function WeekPageCards({ children }: { readonly children: ReactNode }): JSX.Element {
  return (
    <OverviewLayoutContext.Provider value="week-page">
      <div data-overview-variant="week-page" className="@container/overview min-w-0">
        {children}
      </div>
    </OverviewLayoutContext.Provider>
  );
}
