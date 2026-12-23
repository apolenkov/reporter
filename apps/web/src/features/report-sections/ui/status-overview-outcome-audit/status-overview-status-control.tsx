import type { ItemWorkflowStatus } from "@weeklyreport/shared";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from "@weeklyreport/ui/components/ui/dropdown-menu";
import { ArrowRight, Check, CircleHelp } from "lucide-react";
import { type JSX, useId, useRef } from "react";
import { toast } from "sonner";

import type { AppLocale } from "../../../../i18n/config";
import { type AppTranslator, useAppLocale, useTranslations } from "../../../../i18n/provider";
import { createTranslatorFor } from "../../../../i18n/translate";
import { statusInputKind } from "../../model/item-status/item-status";
import { statusOverviewItemActions } from "../../model/stage-ownership/status-overview-items";
import { overviewStatusControlId } from "../../model/stage-ownership/status-overview-lineage";
import type { StatusOverviewItem } from "../../model/status-overview-next-step/status-overview";
import {
  StaticStatusIcon,
  StatusTrigger,
} from "../overview-record-context/overview-status-trigger";
import {
  type ActionProps,
  canResolveFromStatus,
  identityOf,
  MENU_ITEM_CLASS,
} from "../status-overview-inline-item-editor/status-overview-item-actions";
import { ProgressIcon } from "../status-overview-inline-item-editor/status-overview-item-icons";
import { statusOverviewProgressLabel } from "../status-overview-item-metadata/status-overview-item-metadata";

function statusLabelOf(item: StatusOverviewItem, locale: AppLocale): string {
  const t = createTranslatorFor(locale, "leadOverview");
  if (item.needsConfirmation) return t("ctl.ns");
  const unplanned = item.continuity === "unplanned" ? t("ctl.un") : "";
  return t("ctl.co", {
    text: item.text,
    status: statusOverviewProgressLabel(item, locale),
    unplanned,
  });
}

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

function StatusMenuItems({
  item,
  onChoose,
  canConfirm,
  locked,
  reasonIds,
}: {
  readonly item: StatusOverviewItem;
  readonly onChoose: (status: ItemWorkflowStatus) => void;
  readonly canConfirm: boolean;
  readonly locked: boolean;
  readonly reasonIds: string | undefined;
}) {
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

function RiskStatusReason({
  id,
  text,
}: {
  readonly id: string;
  readonly text: string | null | undefined;
}) {
  const t = useTranslations("leadOverview");
  return text ? (
    <p
      id={id}
      data-testid="overview-status-risk-reason"
      className="px-2 py-1 text-compact text-[var(--color-muted-foreground)] break-words"
    >
      {t("ctl.rr", { text })}
    </p>
  ) : null;
}

function describedByIds(...ids: readonly (string | null)[]): string | undefined {
  return ids.filter((id) => id !== null).join(" ") || undefined;
}

function StatusLockReason({
  id,
  text,
}: {
  readonly id: string;
  readonly text: string | null | undefined;
}) {
  return text ? (
    <p
      id={id}
      data-testid="overview-status-lock-reason"
      className="px-2 py-1 text-compact text-[var(--color-muted-foreground)] break-words"
    >
      {text}
    </p>
  ) : null;
}

// Choosing the status a carried item already shows is the confirmation.
function chooseStatus({
  item,
  status,
  focusKey,
  lockReason,
  onSetStatus,
  onConfirmItem,
  inlineChoice,
}: {
  readonly item: StatusOverviewItem;
  readonly status: ItemWorkflowStatus;
  readonly focusKey: string;
  readonly lockReason: string | null;
  readonly onSetStatus: ActionProps["onSetStatus"];
  readonly onConfirmItem: ActionProps["onConfirmItem"];
  readonly inlineChoice: { current: boolean };
}): void {
  if (item.needsConfirmation === true && status === item.workflowStatus && onConfirmItem) {
    onConfirmItem(item);
    return;
  }
  if (item.statusRiskText || lockReason) return;
  inlineChoice.current = statusInputKind(item, status) !== null;
  void onSetStatus?.(item, status, focusKey);
}

// The terminal outcome is one level inside the status menu, never a second menu.
function ResolvePlanMenuItem({
  item,
  lockReason,
  onResolvePlan,
}: {
  readonly item: StatusOverviewItem;
  readonly lockReason: string | null;
  readonly onResolvePlan: ActionProps["onResolvePlan"];
}) {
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

function WeekMoveOption({
  item,
  moveReason,
  focusKey,
  onMoveItem,
}: Pick<ActionProps, "item" | "onMoveItem"> & {
  focusKey: string;
  moveReason: string | undefined;
}) {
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
function StatusIcon({ item }: { item: StatusOverviewItem }) {
  if (item.needsConfirmation) return <CircleHelp aria-hidden="true" className="size-5" />;
  return <ProgressIcon status={item.resolution ? "wont_do" : item.workflowStatus} />;
}
/**
 * The status icon is the one primary interaction: it opens a menu of statuses
 * (a cycling click would pass over statuses that need a reason). Where no
 * status can be written it stays a plain, non-interactive image.
 */
export function StatusControl({
  item,
  onSetStatus,
  onConfirmItem,
  onResolvePlan,
  onMoveItem,
  moveReason,
  lockReason = null,
}: Pick<ActionProps, "item" | "onSetStatus" | "onConfirmItem" | "onResolvePlan" | "onMoveItem"> & {
  /** While set, every choice is inactive and this is shown as the reason. */
  readonly moveReason?: string | undefined;
  readonly lockReason?: string | null;
}): JSX.Element {
  const locale = useAppLocale();
  const inlineChoice = useRef(false);
  const { riskReasonId, lockReasonId, reasonIds } = useStatusReasons(item, lockReason);
  const label = statusLabelOf(item, locale);
  const carried = item.needsConfirmation === true;
  const icon = <StatusIcon item={item} />;
  if (statusOverviewItemActions(item).primary !== "status" || onSetStatus === undefined) {
    return <StaticStatusIcon label={label}>{icon}</StaticStatusIcon>;
  }
  const focusKey = overviewStatusControlId(item);
  const statusActions = {
    item,
    focusKey,
    lockReason,
    onSetStatus,
    onConfirmItem,
    inlineChoice,
  };
  return (
    <DropdownMenu>
      <StatusTrigger id={carried ? focusKey : undefined} label={label} focusKey={focusKey}>
        {icon}
      </StatusTrigger>
      <DropdownMenuContent
        align="start"
        aria-describedby={reasonIds}
        onCloseAutoFocus={(event) => {
          if (inlineChoice.current) event.preventDefault();
          inlineChoice.current = false;
        }}
        className="max-w-[min(24rem,calc(100vw-2rem))]"
      >
        <RiskStatusReason id={riskReasonId} text={item.statusRiskText} />
        <StatusLockReason id={lockReasonId} text={lockReason} />
        <StatusMenuItems
          item={item}
          onChoose={(status) => {
            chooseStatus({ ...statusActions, status });
          }}
          canConfirm={carried && onConfirmItem !== undefined}
          locked={lockReason !== null}
          reasonIds={reasonIds}
        />
        <DropdownMenuSeparator />
        <WeekMoveOption {...{ item, focusKey, onMoveItem }} moveReason={lockReason ?? moveReason} />
        <ResolvePlanMenuItem item={item} lockReason={lockReason} onResolvePlan={onResolvePlan} />
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function useStatusReasons(item: StatusOverviewItem, lockReason: string | null) {
  const riskReasonId = useId();
  const lockReasonId = useId();
  const reasonIds = describedByIds(
    item.statusRiskText ? riskReasonId : null,
    lockReason ? lockReasonId : null,
  );
  return { riskReasonId, lockReasonId, reasonIds };
}
