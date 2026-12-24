"use client";

import { Button } from "@weeklyreport/ui/components/ui/button";
import type { JSX } from "react";

import { useTranslations } from "../../../../../../i18n/provider";
import { CollapseIcon } from "../lead-form-dialogs/lead-form-icons";

interface ToolbarTrailingSlotProps {
  readonly groupExpanded: boolean;
  readonly setGroupExpanded: (update: (previous: boolean) => boolean) => void;
}

// The trailing slot holds collapse/expand-all: the slot stays reserved so
// adding or removing records in-session never shifts the row.
export function ToolbarTrailingSlot({
  groupExpanded,
  setGroupExpanded,
}: ToolbarTrailingSlotProps): JSX.Element {
  const t = useTranslations("leadHeader");
  const collapseAllLabel = groupExpanded ? t("toolbar.collapseAll") : t("toolbar.expandAll");

  return (
    <Button
      type="button"
      variant="outline"
      size="icon-sm"
      onClick={() => {
        setGroupExpanded((prev) => !prev);
      }}
      aria-label={collapseAllLabel}
      title={collapseAllLabel}
    >
      <CollapseIcon />
    </Button>
  );
}
