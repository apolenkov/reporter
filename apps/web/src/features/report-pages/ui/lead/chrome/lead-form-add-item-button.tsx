"use client";

import type { ReactNode } from "react";

import { useTranslations } from "../../../../../i18n/provider";
import type { LeadFormLoadedViewModel } from "../../../../report-sections";
import { LeadFormAddButton } from "./lead-form-add-button";

type AssignedProducts = LeadFormLoadedViewModel["products"];

function AddItemButton({
  onClick,
  products,
  activities,
}: {
  readonly onClick: () => void;
  readonly products: AssignedProducts;
  readonly activities: LeadFormLoadedViewModel["activityOptions"];
}) {
  const t = useTranslations("leadHeader");
  const parent = products[0] ?? activities[0];
  return (
    <LeadFormAddButton
      onClick={onClick}
      disabled={parent === undefined}
      title={
        parent !== undefined
          ? t("header.addItemTo", { name: parent.name })
          : t("header.noRecordParents")
      }
    >
      {t("header.addItem")}
    </LeadFormAddButton>
  );
}

interface AddItemActionOptions {
  readonly products: AssignedProducts;
  readonly activities: LeadFormLoadedViewModel["activityOptions"];
}

// Read-only sections pass `null`, not an empty element: AccordionSection keys
// its chevron placement off the presence of the actions slot.
export function addItemAction(
  readOnly: boolean,
  onClick: () => void,
  { products, activities }: AddItemActionOptions,
): ReactNode {
  return readOnly ? null : (
    <AddItemButton onClick={onClick} products={products} activities={activities} />
  );
}
