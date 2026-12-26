import { type JSX, useEffect, useRef, useState } from "react";

import { useTranslations } from "../../../../../../i18n/provider";
import { ConfirmationDialog } from "../../../../../../shared/ui/dialogs/confirmation-dialog";

export type OccupiedWeek = "current" | "next";

export function usePlacementConfirmation(scope: string | null): {
  ask: (week: OccupiedWeek) => Promise<boolean>;
  week: OccupiedWeek | null;
  choose: (accept: boolean) => void;
} {
  const pending = useRef<((accept: boolean) => void) | null>(null);
  const [prompt, setPrompt] = useState<{
    week: OccupiedWeek;
    scope: string | null;
  } | null>(null);
  useEffect(
    () => () => {
      pending.current?.(false);
      pending.current = null;
    },
    [scope],
  );
  const choose = (accept: boolean) => {
    pending.current?.(accept);
    pending.current = null;
    setPrompt(null);
  };
  const ask = (week: OccupiedWeek) =>
    new Promise<boolean>((resolve) => {
      pending.current?.(false);
      pending.current = resolve;
      setPrompt({ week, scope });
    });
  return { ask, week: prompt?.scope === scope ? prompt.week : null, choose };
}

// One of the dialog's two answers, bound to the pending ask.
function placementChoice(choose: (accept: boolean) => void, accept: boolean): () => void {
  return () => {
    choose(accept);
  };
}

export function OverviewPlacementConfirmation({
  week,
  choose,
}: {
  readonly week: OccupiedWeek | null | undefined;
  readonly choose: (accept: boolean) => void;
}): JSX.Element | null {
  const t = useTranslations("leadRecords");
  const common = useTranslations("common");
  if (!week) return null;
  const current = week === "current";
  return (
    <ConfirmationDialog
      open
      onClose={placementChoice(choose, false)}
      onConfirm={placementChoice(choose, true)}
      title={
        current ? t("overview.placement.alreadyThisWeek") : t("overview.placement.alreadyNextWeek")
      }
      description={
        current ? t("overview.placement.nothingMovedThis") : t("overview.placement.bringExisting")
      }
      confirmLabel={
        current ? t("overview.placement.useThisWeek") : t("overview.placement.bringIntoThisWeek")
      }
      cancelLabel={common("actions.cancel")}
    />
  );
}
