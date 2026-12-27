import { Button } from "@weeklyreport/ui/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@weeklyreport/ui/components/ui/dropdown-menu";
import { ChevronDown, CircleHelp } from "lucide-react";
import { type JSX, type RefObject, useId, useRef, useState } from "react";

import type { AppLocale } from "../../../../i18n/config";
import { useAppLocale, useTranslations } from "../../../../i18n/provider";
import { createTranslatorFor } from "../../../../i18n/translate";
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
import { useOverviewLayout } from "../week-page/overview-layout-context";
import {
  canMarkDoneQuickly,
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

/** The icon sets Done in one click; the menu retains every choice. */
function StatusMenuTrigger({ label }: { readonly label: string }): JSX.Element {
  return (
    <DropdownMenuTrigger asChild>
      <Button
        variant="bare"
        type="button"
        aria-label={label}
        title={label}
        className={ICON_BUTTON_CLASS}
      >
        <ChevronDown aria-hidden="true" className="size-4" />
      </Button>
    </DropdownMenuTrigger>
  );
}

type StatusChoiceActions = Omit<Parameters<typeof chooseStatus>[0], "status">;

interface StatusIconButtonProps {
  readonly actions: StatusChoiceActions;
  readonly quick: boolean;
  readonly label: string;
  readonly icon: JSX.Element;
  readonly onMenu: () => void;
}

/** The primary button: Done in one click while it is writable, else the menu. */
function StatusIconButton({
  actions,
  quick,
  label,
  icon,
  onMenu,
}: StatusIconButtonProps): JSX.Element {
  const locale = useAppLocale();
  return (
    <Button
      // The submit-readiness summary deep-links to this id and focus key.
      variant="bare"
      id={actions.item.needsConfirmation === true ? actions.focusKey : undefined}
      type="button"
      data-print-content="true"
      aria-description={quick ? statusOverviewProgressLabel(actions.item, locale) : undefined}
      aria-label={label}
      title={label}
      data-overview-focus={actions.focusKey}
      className={ICON_BUTTON_CLASS}
      onClick={() => {
        if (quick) chooseStatus({ ...actions, status: "done" });
        else onMenu();
      }}
    >
      {icon}
    </Button>
  );
}

interface LiveStatusControlProps extends StatusControlProps {
  readonly label: string;
  readonly icon: JSX.Element;
}

interface StatusTriggersProps {
  readonly actions: StatusChoiceActions;
  readonly quick: boolean;
  readonly label: string;
  readonly icon: JSX.Element;
  readonly onMenu: () => void;
}

function FrequentChoices({ actions }: { readonly actions: StatusChoiceActions }) {
  const t = useTranslations("leadOverview");
  const tc = useTranslations("common");
  const quiet = useOverviewLayout() === "week-page";
  if (!quiet || !actions.onSetStatus) return null;
  const choices = ["in_progress", "paused"] as const;
  return choices
    .filter((status) => status !== actions.item.workflowStatus)
    .map((status) => {
      const action = status === "paused" ? t("sh.pe") : tc("progress.inProgress");
      const label = t("ctl.quick", { action, text: actions.item.text });
      return (
        <Button
          key={status}
          type="button"
          variant="bare"
          className={ICON_BUTTON_CLASS}
          aria-label={label}
          title={label}
          onClick={() => {
            chooseStatus({ ...actions, status });
          }}
        >
          <ProgressIcon status={status} />
        </Button>
      );
    });
}

/** The icon and the quiet all-statuses menu beside it, as one row. */
function StatusTriggers({ actions, quick, label, icon, onMenu }: StatusTriggersProps): JSX.Element {
  const t = useTranslations("leadOverview");
  return (
    <span className="overview-status-buttons inline-flex min-w-0 items-center">
      <StatusIconButton actions={actions} quick={quick} label={label} icon={icon} onMenu={onMenu} />
      {quick ? <FrequentChoices actions={actions} /> : null}
      <StatusMenuTrigger label={t("ctl.am", { text: actions.item.text })} />
    </span>
  );
}

/**
 * The live form of the control, where a status can be written: Done — the
 * lead's most frequent choice — lands in a single click on the icon, alongside common choices on the week page. Where Done cannot be written yet
 * (a risk, a lock, an unconfirmed carry, a terminal outcome) the icon opens
 * that same menu so the reason stays visible.
 */
function LiveStatusControl({ label, icon, ...props }: LiveStatusControlProps): JSX.Element {
  const { item, onSetStatus, onConfirmItem, lockReason = null } = props;
  const t = useTranslations("leadOverview");
  const [menuOpen, setMenuOpen] = useState(false);
  const inlineChoice = useRef(false);
  const reasons = useStatusReasons(item, lockReason);
  const focusKey = overviewStatusControlId(item);
  const quick = canMarkDoneQuickly(item, lockReason);
  const onInlineChoice = (opensInput: boolean) => {
    inlineChoice.current = opensInput;
  };
  const actions = { item, focusKey, lockReason, onSetStatus, onConfirmItem, onInlineChoice };
  return (
    <DropdownMenu open={menuOpen} onOpenChange={setMenuOpen}>
      <StatusTriggers
        actions={actions}
        quick={quick}
        label={quick ? t("ctl.md", { text: item.text }) : label}
        icon={icon}
        onMenu={() => {
          setMenuOpen(true);
        }}
      />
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
  const label = statusLabelOf(item, locale);
  const icon = <StatusIcon item={item} />;
  if (statusOverviewItemActions(item).primary !== "status" || onSetStatus === undefined) {
    return <StaticStatusIcon label={label}>{icon}</StaticStatusIcon>;
  }
  return <LiveStatusControl {...props} {...{ label, icon }} />;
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
