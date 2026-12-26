import type { ItemWorkflowStatus } from "@weeklyreport/shared";
import { DropdownMenuItem } from "@weeklyreport/ui/components/ui/dropdown-menu";
import { ArrowRight, Check } from "lucide-react";
import type { JSX } from "react";
import { toast } from "sonner";

import { type AppTranslator, useTranslations } from "../../../../i18n/provider";
import { statusInputKind } from "../../model/item-status/item-status";
import type { StatusOverviewItem } from "../../model/status-overview-next-step/status-overview";
import {
  type ActionProps,
  canResolveFromStatus,
  identityOf,
  MENU_ITEM_CLASS,
} from "../status-overview-inline-item-editor/status-overview-item-actions";
import { ProgressIcon } from "../status-overview-inline-item-editor/status-overview-item-icons";

const CURRENT_CHOICES: readonly ItemWorkflowStatus[] = [
  "done",
  "in_progress",
  "planned",
  "paused",
  "postponed",
];
function currentChoiceLabel(
  status: ItemWorkflowStatus,
  t: AppTranslator<"leadOverview">,
  tc: AppTranslator<"common">,
): string {
  switch (status) {
    case "done":
      return tc("progress.done");
    case "in_progress":
      return tc("progress.inProgress");
    case "planned":
      return t("sh.ns2");
    case "paused":
      return t("sh.pe");
    case "postponed":
      return tc("progress.postponed");
  }
}

interface StatusMenuItemsProps {
  readonly item: StatusOverviewItem;
  readonly onChoose: (status: ItemWorkflowStatus) => void;
  readonly canConfirm: boolean;
  readonly locked: boolean;
  readonly reasonIds: string | undefined;
}

export function StatusMenuItems({
  item,
  onChoose,
  canConfirm,
  locked,
  reasonIds,
}: StatusMenuItemsProps): JSX.Element[] {
  const t = useTranslations("leadOverview");
  const tc = useTranslations("common");
  return CURRENT_CHOICES.map((status) => {
    const current = status === item.workflowStatus;
    return (
      <DropdownMenuItem
        key={status}
        aria-current={current ? "true" : undefined}
        disabled={locked || (Boolean(item.statusRiskText) && !(current && canConfirm))}
        aria-describedby={reasonIds}
        onSelect={() => {
          onChoose(status);
        }}
        className={MENU_ITEM_CLASS}
      >
        <ProgressIcon status={status} />
        <span className="flex-1">{currentChoiceLabel(status, t, tc)}</span>
        {current ? <Check aria-hidden="true" className="size-4" /> : null}
      </DropdownMenuItem>
    );
  });
}

type ChooseStatusArgs = Pick<ActionProps, "onSetStatus" | "onConfirmItem"> & {
  readonly item: StatusOverviewItem;
  readonly status: ItemWorkflowStatus;
  readonly focusKey: string;
  readonly lockReason: string | null;
  readonly onInlineChoice: (opensInput: boolean) => void;
};

/**
 * Done is the one status the icon writes in a single click. It stays out of
 * the quick path where Done is already set (the icon then serves to change it)
 * or where no status can be written yet: a covering risk, an open input or a
 * running write (the lock), an unconfirmed carry (the menu holds its
 * confirmation), and a terminal outcome (only its menu can lift it).
 */
export function canMarkDoneQuickly(item: StatusOverviewItem, lockReason: string | null): boolean {
  return (
    item.source === "current" &&
    item.workflowStatus !== "done" &&
    item.resolution == null &&
    item.needsConfirmation !== true &&
    !item.statusRiskText &&
    lockReason === null
  );
}

// Choosing the status a carried item already shows is the confirmation.
export function chooseStatus({
  item,
  status,
  focusKey,
  lockReason,
  onSetStatus,
  onConfirmItem,
  onInlineChoice,
}: ChooseStatusArgs): void {
  if (item.needsConfirmation === true && status === item.workflowStatus && onConfirmItem) {
    onConfirmItem(item);
    return;
  }
  if (item.statusRiskText || lockReason) return;
  onInlineChoice(statusInputKind(item, status) !== null);
  void onSetStatus?.(item, status, { focusKey });
}

type ResolvePlanProps = Pick<ActionProps, "item" | "onResolvePlan"> & {
  readonly lockReason: string | null;
};

// The terminal outcome is one level inside the status menu, never a second menu.
export function ResolvePlanMenuItem({
  item,
  lockReason,
  onResolvePlan,
}: ResolvePlanProps): JSX.Element {
  const t = useTranslations("leadOverview");
  const reason =
    lockReason ??
    item.statusRiskText ??
    (!onResolvePlan || !canResolveFromStatus(item) ? t("ctl.cc") : undefined);
  return (
    <DropdownMenuItem
      aria-disabled={!!reason}
      aria-description={reason}
      onSelect={(event) => {
        if (reason) {
          event.preventDefault();
          toast.info(reason);
        } else onResolvePlan?.(item, `resolve:${item.source}:${identityOf(item)}`);
      }}
      className={MENU_ITEM_CLASS}
    >
      <ProgressIcon status="wont_do" />
      {t("ctl.wd")}
    </DropdownMenuItem>
  );
}

type WeekMoveProps = Pick<ActionProps, "item" | "onMoveItem"> & {
  focusKey: string;
  moveReason: string | undefined;
};

export function WeekMoveOption({
  item,
  moveReason,
  focusKey,
  onMoveItem,
}: WeekMoveProps): JSX.Element {
  const t = useTranslations("leadOverview");
  const reason = moveReason ?? (!onMoveItem ? t("ctl.cm") : undefined);
  return (
    <DropdownMenuItem
      aria-disabled={!!reason}
      aria-description={reason}
      onSelect={(event) => {
        if (reason) {
          event.preventDefault();
          toast.info(reason);
        } else onMoveItem?.(item, "next", focusKey);
      }}
    >
      <ArrowRight />
      {t("sh.mn")}
    </DropdownMenuItem>
  );
}
