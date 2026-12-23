"use client";

import { TooltipProvider } from "@weeklyreport/ui/components/ui/sheet/tooltip";
import type { JSX, ReactNode } from "react";

// Thin wrapper over the shared tooltip provider. Report surfaces mount one
// provider so every stage, badge and row tooltip shares one delay and layer.
export function SdlcTooltipProvider({ children }: { readonly children: ReactNode }): JSX.Element {
  return <TooltipProvider>{children}</TooltipProvider>;
}
