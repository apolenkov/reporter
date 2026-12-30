"use client";
import { Button } from "@weeklyreport/ui/components/ui/button";
import type { JSX, ReactNode } from "react";

import { useTranslations } from "../../../../../i18n/provider";
import { WholeWords } from "../../../../../shared/ui/layout/whole-words";
import { type RowActionItem, RowActions } from "../../../../../shared/ui/row-actions/row-actions";

interface SummaryProps {
  readonly title: string;
  readonly details: ReactNode;
  readonly showDetails: boolean;
  readonly notice: ReactNode;
  readonly toggleId: string;
  readonly panelId: string;
  readonly expanded: boolean;
  readonly toggle: () => void;
  readonly edit: () => void;
  readonly archive: RowActionItem;
}

function PhoneTitle({ title, expanded }: Pick<SummaryProps, "title" | "expanded">) {
  return (
    <span className="w-full min-w-0 text-base leading-[1.15] font-semibold">
      {expanded ? <WholeWords text={title} /> : <span className="block truncate">{title}</span>}
    </span>
  );
}

function ObjectToggle(props: SummaryProps) {
  const { expanded, details, toggleId, panelId, title, notice, toggle } = props;
  return (
    <Button
      type="button"
      variant="bare"
      id={toggleId}
      aria-expanded={expanded}
      aria-controls={panelId}
      onClick={toggle}
      className="flex min-h-[var(--touch-target-min)] min-w-0 flex-1 flex-col items-start gap-0 whitespace-normal rounded-lg p-0 text-left"
    >
      <PhoneTitle title={title} expanded={expanded} />
      <span className="flex w-full flex-col items-start text-xs leading-[1.2] font-normal text-muted-foreground">
        <span className={expanded || props.showDetails ? "max-w-full" : "sr-only"}>{details}</span>
        {notice}
      </span>
    </Button>
  );
}
export function PhoneObject(props: SummaryProps): JSX.Element {
  const t = useTranslations("common");
  const edit = { key: "edit", label: t("actions.edit"), onSelect: props.edit };
  return (
    <div className="flex items-center gap-2 px-2 py-0.5 [&_button[data-size=icon-sm]]:size-[var(--touch-target-min)]">
      <ObjectToggle {...props} />
      <RowActions phoneMenu name={props.title} items={[edit, props.archive]} />
    </div>
  );
}
