"use client";

import { DropdownMenuItem } from "@weeklyreport/ui/components/ui/dropdown-menu";
import { CircleCheck, History, MessageSquare, Pencil, Undo2 } from "lucide-react";
import { type JSX, useState } from "react";

import { useAppLocale, useTranslations } from "../../../../i18n/provider";
import { overviewStatusControlId } from "../../model/stage-ownership/status-overview-lineage";
import {
  type ActionProps,
  canResolveFromStatus,
  MENU_ITEM_CLASS,
} from "../status-overview-inline-item-editor/status-overview-item-actions";
import { statusOverviewProgressLabel } from "../status-overview-item-metadata/status-overview-item-metadata";
import { useEditSlot } from "../status-overview-item-metadata/use-record-line";
import {
  hasOutcomeHistory,
  OutcomeHistory,
} from "../status-overview-outcome-audit/status-overview-outcome-audit";
import {
  ResolvePlanMenuItem,
  WeekMoveOption,
} from "../status-overview-outcome-audit/status-overview-status-menu";
import { PhoneMenu, PhoneMenuItem, PhoneMenuList } from "./phone-menu";
import { PhoneWindow, PhoneWindowPage } from "./phone-window";

export interface PhoneRecordLine {
  readonly editable: boolean;
  readonly suspended: boolean;
  readonly moveReason: string | undefined;
  readonly openRecord: () => void;
  readonly openDiscussion: () => void;
}

interface PhoneRecordMenuProps {
  readonly actions: ActionProps;
  readonly line: PhoneRecordLine;
}

function canEdit({ actions, line }: PhoneRecordMenuProps): boolean {
  return line.editable && actions.onEditItem !== undefined;
}

function hasMenu(props: PhoneRecordMenuProps): boolean {
  const { item, onRestorePlan } = props.actions;
  if (canEdit(props) || item.comments.length > 0) return true;
  return item.canRestore && onRestorePlan !== undefined;
}

// The status itself is changed in the window. A carried record can also stay as it is.
function ConfirmItem({ item, onConfirmItem }: ActionProps) {
  const t = useTranslations("leadOverview");
  const locale = useAppLocale();
  if (!item.needsConfirmation || !onConfirmItem) return null;
  const status = statusOverviewProgressLabel({ ...item, needsConfirmation: false }, locale);
  return (
    <DropdownMenuItem
      className={MENU_ITEM_CLASS}
      onSelect={() => {
        onConfirmItem(item);
      }}
    >
      <CircleCheck aria-hidden="true" />
      {t("ph.keepStatus", { status })}
    </DropdownMenuItem>
  );
}

function EditItems(props: PhoneRecordMenuProps) {
  const { actions, line } = props;
  const { item, onMoveItem, onResolvePlan } = actions;
  const tc = useTranslations("common");
  if (!canEdit(props)) return null;
  return (
    <>
      <PhoneMenuItem act={line.openRecord}>
        <Pencil aria-hidden="true" />
        {tc("actions.edit")}
      </PhoneMenuItem>
      <ConfirmItem {...actions} />
      {onMoveItem && !line.moveReason ? (
        <WeekMoveOption
          item={item}
          moveReason={undefined}
          focusKey={overviewStatusControlId(item)}
          onMoveItem={onMoveItem}
        />
      ) : null}
      {onResolvePlan && !item.statusRiskText && canResolveFromStatus(item) ? (
        <ResolvePlanMenuItem item={item} lockReason={null} onResolvePlan={onResolvePlan} />
      ) : null}
    </>
  );
}

function RestItems({ actions, line }: PhoneRecordMenuProps) {
  const t = useTranslations("leadOverview");
  const { item, onRestorePlan } = actions;
  return (
    <>
      {item.canRestore && onRestorePlan ? (
        <PhoneMenuItem
          act={() => {
            onRestorePlan(item, overviewStatusControlId(item));
          }}
        >
          <Undo2 aria-hidden="true" />
          {t("mt.rs")}
        </PhoneMenuItem>
      ) : null}
      {item.comments.length > 0 ? (
        <PhoneMenuItem act={line.openDiscussion}>
          <MessageSquare aria-hidden="true" />
          {t("sh.dc2", { count: item.comments.length })}
        </PhoneMenuItem>
      ) : null}
    </>
  );
}

function HistoryWindow({
  item,
  opener,
  close,
}: {
  readonly item: ActionProps["item"];
  readonly opener: HTMLButtonElement;
  readonly close: () => void;
}) {
  const title = useTranslations("leadOverview")("au.h");
  return (
    <PhoneWindow
      title={title}
      onEscapeKeyDown={close}
      onInteractOutside={close}
      onCloseAutoFocus={(event) => {
        event.preventDefault();
        opener.focus();
      }}
    >
      <PhoneWindowPage title={title} onClose={close}>
        <OutcomeHistory item={item} />
      </PhoneWindowPage>
    </PhoneWindow>
  );
}

function MenuItems(props: PhoneRecordMenuProps & { readonly history: boolean }) {
  const t = useTranslations("leadOverview");
  const [opener, setOpener] = useState<HTMLButtonElement | null>(null);
  const close = () => {
    setOpener(null);
  };
  return (
    <>
      <PhoneMenuList>
        <EditItems {...props} />
        <RestItems {...props} />
        {props.history && (
          <PhoneMenuItem act={setOpener}>
            <History aria-hidden="true" />
            {t("au.h")}
          </PhoneMenuItem>
        )}
      </PhoneMenuList>
      {opener && <HistoryWindow item={props.actions.item} opener={opener} close={close} />}
    </>
  );
}

/** The actions of a record. Only those that work now are listed. */
export function PhoneRecordMenu(props: PhoneRecordMenuProps): JSX.Element | null {
  const { item } = props.actions;
  const t = useTranslations("leadOverview");
  const history = item.source === "current" && hasOutcomeHistory(item);
  const visible = history || hasMenu(props);
  const reserve = useEditSlot(props.line.suspended, visible);
  if (!visible)
    return reserve ? (
      <span aria-hidden="true" data-reserved-edit="" className="-mr-2 size-11 shrink-0" />
    ) : null;
  const focusKey = overviewStatusControlId(item);
  return (
    <PhoneMenu
      // The submit check leads to this id and focus key.
      id={item.needsConfirmation === true ? focusKey : undefined}
      data-overview-focus={focusKey}
      aria-label={t("ph.actions", { name: item.text })}
    >
      <MenuItems {...props} history={history} />
    </PhoneMenu>
  );
}
