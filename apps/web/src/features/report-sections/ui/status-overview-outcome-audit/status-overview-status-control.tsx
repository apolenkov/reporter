import { Button } from "@weeklyreport/ui/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@weeklyreport/ui/components/ui/dropdown-menu";
import { CircleHelp } from "lucide-react";
import { type JSX, type RefObject, useId, useRef, useState } from "react";

import type { AppLocale } from "../../../../i18n/config";
import { useAppLocale, useTranslations } from "../../../../i18n/provider";
import { createTranslatorFor } from "../../../../i18n/translate";
import { HintTooltip } from "../../../../shared/ui/report-shell/reason-tooltip";
import { statusOverviewItemActions } from "../../model/stage-ownership/status-overview-items";
import { overviewStatusControlId } from "../../model/stage-ownership/status-overview-lineage";
import type { StatusOverviewItem } from "../../model/status-overview-next-step/status-overview";
import { StaticStatusIcon } from "../overview-record-context/overview-status-trigger";
import {
  type ActionProps,
  ICON_BUTTON_CLASS,
} from "../status-overview-inline-item-editor/status-overview-item-actions";
import { ProgressIcon } from "../status-overview-inline-item-editor/status-overview-item-icons";
import { statusOverviewProgressLabel } from "../status-overview-item-metadata/status-overview-item-metadata";
import {
  chooseStatus,
  ResolvePlanMenuItem,
  StatusMenuItems,
  WeekMoveOption,
} from "./status-overview-status-menu";

function unplannedSuffix(item: StatusOverviewItem, locale: AppLocale): string {
  return item.continuity === "unplanned"
    ? createTranslatorFor(locale, "leadOverview")("ctl.un")
    : "";
}

function statusDescription(item: StatusOverviewItem, locale: AppLocale): string {
  return statusOverviewProgressLabel(item, locale) + unplannedSuffix(item, locale);
}

function statusLabelOf(item: StatusOverviewItem, locale: AppLocale): string {
  const t = createTranslatorFor(locale, "leadOverview");
  if (item.needsConfirmation) return t("ctl.ns");
  return t("ctl.co", {
    text: item.text,
    status: statusOverviewProgressLabel(item, locale),
    unplanned: unplannedSuffix(item, locale),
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
  readonly weekEdit?: JSX.Element | undefined;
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
  const t = useTranslations("leadOverview");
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
      {item.needsConfirmation && <DropdownMenuLabel>{t("mt.ns2")}</DropdownMenuLabel>}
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

interface LiveStatusControlProps extends StatusControlProps {
  readonly icon: JSX.Element;
}

type TriggerProps = Pick<LiveStatusControlProps, "item" | "icon"> & {
  readonly menuOpen: boolean;
  readonly focusKey: string;
};

function StatusTrigger({ item, icon, menuOpen, focusKey }: TriggerProps): JSX.Element {
  const t = useTranslations("leadOverview");
  const locale = useAppLocale();
  const description = item.needsConfirmation ? t("mt.ns2") : statusDescription(item, locale);
  const label = item.needsConfirmation ? t("ctl.ns") : t("ctl.am", { text: item.text });
  return (
    <HintTooltip
      content={menuOpen ? "" : t("ctl.edit", { status: description })}
      openOnClick={false}
    >
      <DropdownMenuTrigger asChild>
        <Button
          variant="bare"
          type="button"
          {...(item.needsConfirmation ? { id: focusKey } : {})}
          data-print-content="true"
          data-overview-status-action=""
          data-overview-focus={focusKey}
          aria-label={label}
          aria-description={item.needsConfirmation ? item.text : description}
          className={ICON_BUTTON_CLASS}
        >
          {icon}
        </Button>
      </DropdownMenuTrigger>
    </HintTooltip>
  );
}

function LiveStatusControl(props: LiveStatusControlProps): JSX.Element {
  const { item, icon, weekEdit, lockReason = null } = props;
  const [menuOpen, setMenuOpen] = useState(false);
  const inlineChoice = useRef(false);
  const reasons = useStatusReasons(item, lockReason);
  const focusKey = overviewStatusControlId(item);
  const onInlineChoice = (opensInput: boolean) => {
    inlineChoice.current = opensInput;
  };
  return (
    <DropdownMenu open={menuOpen} onOpenChange={setMenuOpen}>
      <span className="overview-status-buttons inline-flex min-w-0 items-center">
        {weekEdit}
        <StatusTrigger {...{ item, icon, menuOpen, focusKey }} />
      </span>
      <StatusMenuContent
        {...props}
        {...{ lockReason, focusKey, reasons, inlineChoice, onInlineChoice }}
      />
    </DropdownMenu>
  );
}

/**
 * The status icon is the one primary interaction. Where no status can be
 * written at all the icon stays a plain, non-interactive image.
 */
export function StatusControl(props: StatusControlProps): JSX.Element {
  const { item, onSetStatus } = props;
  const locale = useAppLocale();
  const icon = <StatusIcon item={item} />;
  if (statusOverviewItemActions(item).primary !== "status" || onSetStatus === undefined) {
    const label = statusLabelOf(item, locale);
    const hint = item.needsConfirmation ? label : statusDescription(item, locale);
    return (
      <>
        {props.weekEdit}
        <StaticStatusIcon label={label} hint={hint}>
          {icon}
        </StaticStatusIcon>
      </>
    );
  }
  return <LiveStatusControl {...props} icon={icon} />;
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
