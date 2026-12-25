"use client";

import { Button } from "@weeklyreport/ui/components/ui/button";
import { TooltipProvider } from "@weeklyreport/ui/components/ui/sheet/tooltip";
import type { JSX } from "react";

import { useTranslations } from "../../../i18n/provider";
import { ReasonTooltip } from "../../../shared/ui/report-shell/reason-tooltip";
import type { Product } from "../../report-sections";

interface AddItemButtonProps {
  readonly defaultProduct: Product | undefined;
  readonly onAdd: (productId: string) => void;
}

// Disabled when no assigned product can seed the create dialog.
export function AddItemButton({ defaultProduct, onAdd }: AddItemButtonProps): JSX.Element {
  const t = useTranslations("leadBoard");
  return (
    <div className="flex justify-end">
      <TooltipProvider>
        <ReasonTooltip reason={defaultProduct ? undefined : t("board.noProducts")}>
          <Button
            type="button"
            variant="outline"
            className="min-w-34"
            onClick={() => {
              if (defaultProduct) {
                onAdd(defaultProduct.id);
              }
            }}
            aria-disabled={!defaultProduct}
          >
            {t("board.addItem")}
          </Button>
        </ReasonTooltip>
      </TooltipProvider>
    </div>
  );
}
