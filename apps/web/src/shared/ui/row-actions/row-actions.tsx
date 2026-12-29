"use client";

import { Button } from "@weeklyreport/ui/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@weeklyreport/ui/components/ui/dropdown-menu";
import { TooltipProvider } from "@weeklyreport/ui/components/ui/sheet/tooltip";
import { MoreHorizontal } from "lucide-react";
import { type JSX, type RefObject, useId, useRef, useState } from "react";

import { useTranslations } from "../../../i18n/provider";
import { ReasonTooltip } from "../report-shell/reason-tooltip";

export interface RowActionItem {
  readonly key: string;
  readonly label: string;
  readonly ariaLabel?: string | undefined;
  readonly onSelect: (trigger: HTMLButtonElement) => void;
  readonly destructive?: boolean | undefined;
  readonly disabled?: boolean | undefined;
  readonly disabledReason?: string | undefined;
  readonly testId?: string | undefined;
}

interface RowActionEdit {
  readonly ariaLabel: string;
  readonly onClick: () => void;
  readonly testId?: string | undefined;
  readonly disabled?: boolean | undefined;
  readonly disabledReason?: string | undefined;
}

export interface RowPrimaryAction {
  readonly label: string;
  readonly ariaLabel?: string | undefined;
  readonly onClick: () => void;
  readonly testId?: string | undefined;
  readonly disabled?: boolean | undefined;
  readonly busy?: boolean | undefined;
  readonly variant?: "default" | "outline" | undefined;
}

interface RowActionsProps {
  readonly phoneMenu?: boolean;
  readonly name: string;
  readonly edit?: RowActionEdit | undefined;
  readonly items?: readonly RowActionItem[] | undefined;
  readonly primaryAction?: RowPrimaryAction | undefined;
  readonly menuTestId?: string | undefined;
  /** Lets the buttons wrap between `sm` and `lg`, where a wide table is tight. */
  readonly wrapBelowLg?: boolean | undefined;
}

const MENU_ITEM_CLASS =
  "min-h-10 max-md:min-h-[var(--touch-target-min)] focus-visible:ring-2 focus-visible:ring-[var(--color-primary)]";
const CLASS_SIDE_OFFSET = 8;
// A long disabled-reason hint must wrap inside the panel instead of widening the
// menu past a narrow screen: cap the panel to the viewport minus a 2rem budget,
// which leaves a gap from both edges and never binds on desktop menus.
const MENU_MAX_WIDTH_CLASS = "max-w-[calc(100vw-2rem)]";

function RowEditButton({ edit }: { readonly edit: RowActionEdit }): JSX.Element {
  const t = useTranslations("common");
  return (
    <TooltipProvider>
      <ReasonTooltip reason={edit.disabled ? edit.disabledReason : undefined}>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={edit.onClick}
          aria-disabled={edit.disabled ? true : undefined}
          aria-label={edit.ariaLabel}
          data-testid={edit.testId}
        >
          {t("actions.edit")}
        </Button>
      </ReasonTooltip>
    </TooltipProvider>
  );
}

function RowPrimaryButton({ action }: { readonly action: RowPrimaryAction }): JSX.Element {
  return (
    <Button
      type="button"
      variant={action.variant ?? "default"}
      size="sm"
      onClick={action.onClick}
      disabled={action.disabled}
      busy={action.busy}
      aria-label={action.ariaLabel}
      data-testid={action.testId}
    >
      {action.label}
    </Button>
  );
}

function MenuItemBody({
  label,
  reason,
  reasonId,
}: {
  readonly label: string;
  readonly reason: string | undefined;
  readonly reasonId: string;
}) {
  return (
    <span className="flex min-w-0 flex-col gap-0.5">
      <span>{label}</span>
      {reason ? (
        <span
          id={reasonId}
          className="text-xs font-normal break-words whitespace-normal text-[var(--color-muted-foreground)]"
        >
          {reason}
        </span>
      ) : null}
    </span>
  );
}

function RowMenuItem({
  item,
  triggerRef,
}: {
  readonly item: RowActionItem;
  readonly triggerRef: RefObject<HTMLButtonElement | null>;
}): JSX.Element {
  const reasonId = useId();
  const reason = item.disabled === true ? item.disabledReason : undefined;
  return (
    <DropdownMenuItem
      variant={item.destructive === true ? "destructive" : "default"}
      disabled={item.disabled}
      aria-label={item.ariaLabel ?? item.label}
      aria-describedby={reason ? reasonId : undefined}
      data-testid={item.testId}
      className={MENU_ITEM_CLASS}
      onSelect={() => {
        if (triggerRef.current) item.onSelect(triggerRef.current);
      }}
    >
      <MenuItemBody label={item.label} reason={reason} reasonId={reasonId} />
    </DropdownMenuItem>
  );
}

function OverflowTrigger({
  label,
  testId,
  triggerRef,
}: {
  readonly label: string;
  readonly testId: string | undefined;
  readonly triggerRef: RefObject<HTMLButtonElement | null>;
}) {
  return (
    <DropdownMenuTrigger asChild>
      <Button
        ref={triggerRef}
        type="button"
        variant="outline"
        size="icon-sm"
        aria-label={label}
        data-testid={testId}
      >
        <MoreHorizontal aria-hidden="true" className="h-4 w-4" />
      </Button>
    </DropdownMenuTrigger>
  );
}

interface OverflowProps {
  readonly name: string;
  readonly items: readonly RowActionItem[];
  readonly testId: string | undefined;
  readonly phoneMenu?: boolean;
}
function RowOverflowMenu({ phoneMenu, name, items, testId }: OverflowProps): JSX.Element {
  const t = useTranslations("common");
  const triggerRef = useRef<HTMLButtonElement>(null);
  const [region, setRegion] = useState<HTMLElement | null>(null);
  const onOpenChange = (open: boolean) => {
    if (open && phoneMenu) {
      setRegion(triggerRef.current?.closest<HTMLElement>('main, dialog, [role="dialog"]') ?? null);
    }
  };
  const menuLabel = t("actions.moreAria", { name });

  return (
    <DropdownMenu modal={!phoneMenu} onOpenChange={onOpenChange}>
      <OverflowTrigger label={menuLabel} testId={testId} triggerRef={triggerRef} />
      <DropdownMenuContent
        portalContainer={phoneMenu ? region : null}
        align="end"
        aria-label={menuLabel}
        sideOffset={CLASS_SIDE_OFFSET}
        className={`min-w-44 ${MENU_MAX_WIDTH_CLASS} shadow-lg`}
      >
        {items.map((item) => (
          <RowMenuItem key={item.key} item={item} triggerRef={triggerRef} />
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function clusterClassName(wrapBelowLg: boolean): string {
  const singleLine = wrapBelowLg ? "lg:flex-nowrap" : "sm:flex-nowrap";
  return `flex flex-wrap items-center justify-start gap-2 sm:justify-end ${singleLine}`;
}

// One action cluster for every admin list row: optional primary state action,
// the shared Edit button and a labeled overflow menu.
export function RowActions({
  name,
  edit,
  items = [],
  primaryAction,
  menuTestId,
  wrapBelowLg = false,
  phoneMenu = false,
}: RowActionsProps): JSX.Element | null {
  const hasMenu = items.length > 0;
  if (edit === undefined && !hasMenu && primaryAction === undefined) return null;

  return (
    <div className={clusterClassName(wrapBelowLg)}>
      {primaryAction ? <RowPrimaryButton action={primaryAction} /> : null}
      {edit ? <RowEditButton edit={edit} /> : null}
      {hasMenu ? (
        <RowOverflowMenu phoneMenu={phoneMenu} name={name} items={items} testId={menuTestId} />
      ) : null}
    </div>
  );
}
