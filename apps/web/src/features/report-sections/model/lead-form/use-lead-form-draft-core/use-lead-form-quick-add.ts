"use client";

import { useCallback } from "react";

import type { DraftPatch } from "../draft/lead-form-draft-patch";
import type { LeadFormGeneration } from "../lead-form-generation";
import type { LeadFormLoadedContext } from "../lead-form-submit-context";
import type { RiskPrefillRequest } from "../lead-form-write-port/risk-prefill";
import { useGenerationState } from "../lead-form-write-port/use-generation-state";

export interface QuickAddItem {
  readonly week: "current" | "next";
  readonly seq: number;
}

interface UseLeadFormQuickAddArgs {
  readonly apply: (patch: DraftPatch) => void;
  readonly loaded: LeadFormLoadedContext;
  readonly generation: LeadFormGeneration | null;
}

function useQuickAddState(generation: LeadFormGeneration | null) {
  const [pending, setPending] = useGenerationState<QuickAddItem | null>(generation, null);
  const open = useCallback(
    (week: "current" | "next") => {
      setPending({ week, seq: (pending?.seq ?? 0) + 1 });
    },
    [pending?.seq, setPending],
  );
  const clear = useCallback(() => {
    setPending(null);
  }, [setPending]);
  return { pending, open, clear };
}

function useRiskPrefillState(generation: LeadFormGeneration | null) {
  const [pending, setPending] = useGenerationState<RiskPrefillRequest | null>(generation, null);
  const open = useCallback(
    (prefill: Omit<RiskPrefillRequest, "signal">) => {
      setPending({ signal: (pending?.signal ?? 0) + 1, ...prefill });
    },
    [pending?.signal, setPending],
  );
  const clear = useCallback(() => {
    setPending(null);
  }, [setPending]);
  return { pending, open, clear };
}

interface LeadFormQuickAdd {
  readonly quickAdd: (week: "current" | "next") => void;
  readonly pendingQuickAdd: QuickAddItem | null;
  readonly quickAddSave: (
    item: LeadFormLoadedContext["currentWeekItems"][number],
    options?: { readonly addAnother?: boolean },
  ) => void;
  readonly clearQuickAdd: () => void;
  readonly routeToBlocker: (prefill: Omit<RiskPrefillRequest, "signal">) => void;
  readonly pendingRiskPrefill: RiskPrefillRequest | null;
  readonly clearRiskPrefill: () => void;
}

function useQuickAddSave(
  quickAdd: ReturnType<typeof useQuickAddState>,
  { apply, loaded }: Pick<UseLeadFormQuickAddArgs, "apply" | "loaded">,
): LeadFormQuickAdd["quickAddSave"] {
  return useCallback(
    (
      item: LeadFormLoadedContext["currentWeekItems"][number],
      options?: { readonly addAnother?: boolean },
    ) => {
      if (!quickAdd.pending) return;
      const week = quickAdd.pending.week;
      const base = week === "next" ? loaded.nextWeekItems : loaded.currentWeekItems;
      apply({ kind: "week-items", week, items: [...base, item] });
      if (options?.addAnother) {
        quickAdd.open(week);
      } else {
        quickAdd.clear();
      }
    },
    [apply, loaded, quickAdd],
  );
}

// Modal quick-add only routes through `apply` — not version/dual-state writes.
export function useLeadFormQuickAdd({
  apply,
  loaded,
  generation,
}: UseLeadFormQuickAddArgs): LeadFormQuickAdd {
  const quickAdd = useQuickAddState(generation);
  const riskPrefill = useRiskPrefillState(generation);
  const quickAddSave = useQuickAddSave(quickAdd, { apply, loaded });
  return {
    quickAdd: quickAdd.open,
    pendingQuickAdd: quickAdd.pending,
    quickAddSave,
    clearQuickAdd: quickAdd.clear,
    routeToBlocker: riskPrefill.open,
    pendingRiskPrefill: riskPrefill.pending,
    clearRiskPrefill: riskPrefill.clear,
  };
}
