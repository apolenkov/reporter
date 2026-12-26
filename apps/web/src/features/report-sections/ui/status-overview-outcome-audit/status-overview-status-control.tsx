import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuSeparator,
} from "@weeklyreport/ui/components/ui/dropdown-menu";
import { CircleHelp } from "lucide-react";
import { type JSX, type RefObject, useId, useRef } from "react";

import type { AppLocale } from "../../../../i18n/config";
import { useAppLocale, useTranslations } from "../../../../i18n/provider";
import { createTranslatorFor } from "../../../../i18n/translate";
import { statusOverviewItemActions } from "../../model/stage-ownership/status-overview-items";
import { overviewStatusControlId } from "../../model/stage-ownership/status-overview-lineage";
import type { StatusOverviewItem } from "../../model/status-overview-next-step/status-overview";
import {
  StaticStatusIcon,
  StatusTrigger,
} from "../overview-record-context/overview-status-trigger";
import type { ActionProps } from "../status-overview-inline-item-editor/status-overview-item-actions";
import { ProgressIcon } from "../status-overview-inline-item-editor/status-overview-item-icons";
import { statusOverviewProgressLabel } from "../status-overview-item-metadata/status-overview-item-metadata";
import {
  chooseStatus,
  ResolvePlanMenuItem,
  StatusMenuItems,
  WeekMoveOption,
} from "./status-overview-status-menu";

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

function StatusIcon({ item }: { readonly item: StatusOverviewItem }) {
  if (item.needsConfirmation) return <CircleHelp aria-hidden="true" className="size-5" />;
  return <ProgressIcon status={item.resolution ? "wont_do" : item.workflowStatus} />;
}
type StatusControlProps = Pick<
  ActionProps,
  "item" | "onSetStatus" | "onConfirmItem" | "onResolvePlan" | "onMoveItem"
> & {
  /** While set, every choice is inactive and this is shown as the reason. */
  readonly moveReason?: string | undefined;
  readonly lockReason?: string | null;
};

interface StatusMenuContentProps extends StatusControlProps {
  readonly lockReason: string | null;
  readonly focusKey: string;
  readonly reasons: StatusReasons;
  readonly inlineChoice: RefObject<boolean>;
  readonly onInlineChoice: (opensInput: boolean) => void;
}

function StatusChoices(props: StatusMenuContentProps) {
  const { item, focusKey, lockReason, onSetStatus, onConfirmItem, onInlineChoice } = props;
  const statusActions = {
    item,
    focusKey,
    lockReason,
    onSetStatus,
    onConfirmItem,
    onInlineChoice,
  };
  return (
    <StatusMenuItems
      item={item}
      onChoose={(status) => {
        chooseStatus({ ...statusActions, status });
      }}
      canConfirm={item.needsConfirmation === true && onConfirmItem !== undefined}
      locked={lockReason !== null}
      reasonIds={props.reasons.reasonIds}
    />
  );
}

function StatusMenuContent(props: StatusMenuContentProps) {
  const { item, focusKey, lockReason, onMoveItem, onResolvePlan, inlineChoice } = props;
  const { riskReasonId, lockReasonId, reasonIds } = props.reasons;
  return (
    <DropdownMenuContent
      align="start"
      aria-describedby={reasonIds}
      onCloseAutoFocus={(event) => {
        if (inlineChoice.current) event.preventDefault();
        props.onInlineChoice(false);
      }}
      className="max-w-[min(24rem,calc(100vw-2rem))]"
    >
      <RiskStatusReason id={riskReasonId} text={item.statusRiskText} />
      <StatusLockReason id={lockReasonId} text={lockReason} />
      <StatusChoices {...props} />
      <DropdownMenuSeparator />
      <WeekMoveOption
        {...{ item, focusKey, onMoveItem }}
        moveReason={lockReason ?? props.moveReason}
      />
      <ResolvePlanMenuItem item={item} lockReason={lockReason} onResolvePlan={onResolvePlan} />
    </DropdownMenuContent>
  );
}

/**
 * The status icon is the one primary interaction: it opens a menu of statuses
 * (a cycling click would pass over statuses that need a reason). Where no
 * status can be written it stays a plain, non-interactive image.
 */
export function StatusControl(props: StatusControlProps): JSX.Element {
  const { item, onSetStatus, lockReason = null } = props;
  const locale = useAppLocale();
  const inlineChoice = useRef(false);
  const reasons = useStatusReasons(item, lockReason);
  const label = statusLabelOf(item, locale);
  const icon = <StatusIcon item={item} />;
  if (statusOverviewItemActions(item).primary !== "status" || onSetStatus === undefined) {
    return <StaticStatusIcon label={label}>{icon}</StaticStatusIcon>;
  }
  const focusKey = overviewStatusControlId(item);
  const carried = item.needsConfirmation === true;
  const onInlineChoice = (opensInput: boolean) => {
    inlineChoice.current = opensInput;
  };
  return (
    <DropdownMenu>
      <StatusTrigger id={carried ? focusKey : undefined} label={label} focusKey={focusKey}>
        {icon}
      </StatusTrigger>
      <StatusMenuContent
        {...props}
        {...{ lockReason, focusKey, reasons, inlineChoice, onInlineChoice }}
      />
    </DropdownMenu>
  );
}

interface StatusReasons {
  readonly riskReasonId: string;
  readonly lockReasonId: string;
  readonly reasonIds: string | undefined;
}

function useStatusReasons(item: StatusOverviewItem, lockReason: string | null): StatusReasons {
  const riskReasonId = useId();
  const lockReasonId = useId();
  const reasonIds = describedByIds(
    item.statusRiskText ? riskReasonId : null,
    lockReason ? lockReasonId : null,
  );
  return { riskReasonId, lockReasonId, reasonIds };
}
