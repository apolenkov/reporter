"use client";

import { Badge } from "@weeklyreport/ui/components/ui/badge";
import { Button } from "@weeklyreport/ui/components/ui/button";
import type { ComponentType, ReactNode } from "react";
import type { JSX } from "react";

import { type AppTranslator, useTranslations } from "../../../i18n/provider";
import { CheckIcon, DeleteIcon, EditIcon } from "../../../shared/ui/icons/action-icons";
import { LockBadge } from "../../../shared/ui/report-shell/lock-badge";
import { HintTooltip } from "../../../shared/ui/report-shell/reason-tooltip";
import type { KanbanItem } from "../model/status-overview-next-step/types";
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  PauseIcon,
} from "./item-card-status-icons/item-card-status-icons";

type ActionVariant = "outline" | "destructive-outline";

function ActionButton({
  variant,
  onClick,
  label,
  title,
  children,
}: {
  readonly variant: ActionVariant;
  readonly onClick: () => void;
  readonly label: string;
  readonly title?: string;
  readonly children: ReactNode;
}) {
  return (
    <Button
      type="button"
      variant={variant}
      size="icon-sm"
      onClick={onClick}
      aria-label={label}
      title={title}
    >
      {children}
    </Button>
  );
}

interface ItemCardActionsProps {
  readonly item: KanbanItem;
  readonly locked: boolean;
  // Resolve-not-delete (ADR 0015): published-lineage records withhold Delete.
  readonly publishedLocked?: boolean | undefined;
  readonly onEdit?: ((id: string) => void) | undefined;
  readonly onDelete?: ((id: string) => void) | undefined;
  // Move handlers flip status/type in place so durable identity (comment anchors) survives.
  readonly onMarkComplete?: ((id: string) => void) | undefined;
  readonly onMoveToNextWeek?: ((id: string) => void) | undefined;
  readonly onMoveToCurrentWeek?: ((id: string) => void) | undefined;
  readonly onPause?: ((id: string) => void) | undefined;
}

interface ActionBase {
  readonly variant: ActionVariant;
  readonly Icon: ComponentType<{ readonly className?: string }>;
}

interface StatusAction extends ActionBase {
  readonly label: string;
  readonly title: string;
  readonly onAct: (id: string) => void;
}

const MOVE_TO_CURRENT_BASE: ActionBase = {
  variant: "outline",
  Icon: ArrowLeftIcon,
};
const PAUSE_BASE: ActionBase = { variant: "outline", Icon: PauseIcon };
const MARK_COMPLETE_BASE: ActionBase = { variant: "outline", Icon: CheckIcon };
const MOVE_TO_NEXT_BASE: ActionBase = { variant: "outline", Icon: ArrowRightIcon };

function offerAction(
  onAct: ((id: string) => void) | undefined,
  applicable: boolean,
  spec: ActionBase & { readonly label: string; readonly title: string },
): StatusAction | null {
  return onAct && applicable ? { ...spec, onAct } : null;
}

// Left-to-right order is fixed: move back, pause, complete, move forward.
function statusActions(
  props: ItemCardActionsProps,
  t: AppTranslator<"leadBoard">,
): readonly StatusAction[] {
  const open = props.item.status !== "completed";
  return [
    offerAction(props.onMoveToCurrentWeek, open, {
      ...MOVE_TO_CURRENT_BASE,
      label: t("card.moveToCurrent"),
      title: t("card.moveToCurrent"),
    }),
    offerAction(props.onPause, props.item.status === "in-progress", {
      ...PAUSE_BASE,
      label: t("card.pause"),
      title: t("card.pauseTitle"),
    }),
    offerAction(props.onMarkComplete, open, {
      ...MARK_COMPLETE_BASE,
      label: t("card.markComplete"),
      title: t("card.markComplete"),
    }),
    offerAction(props.onMoveToNextWeek, open, {
      ...MOVE_TO_NEXT_BASE,
      label: t("card.moveToNext"),
      title: t("card.moveToNext"),
    }),
  ].filter((action) => action !== null);
}

function StatusActions(props: ItemCardActionsProps) {
  const t = useTranslations("leadBoard");
  return (
    <>
      {statusActions(props, t).map(({ label, title, variant, Icon, onAct }) => (
        <ActionButton
          key={label}
          variant={variant}
          onClick={() => {
            onAct(props.item.id);
          }}
          label={label}
          title={title}
        >
          <Icon className="h-3 w-3" />
        </ActionButton>
      ))}
    </>
  );
}

function DeleteAction({
  id,
  onDelete,
}: {
  readonly id: string;
  readonly onDelete: (id: string) => void;
}) {
  const t = useTranslations("leadBoard");
  return (
    <ActionButton
      variant="destructive-outline"
      onClick={() => {
        onDelete(id);
      }}
      label={t("card.delete")}
    >
      <DeleteIcon className="h-3 w-3" />
    </ActionButton>
  );
}

function EditDeleteActions({
  item,
  publishedLocked = false,
  onEdit,
  onDelete,
}: ItemCardActionsProps) {
  const t = useTranslations("leadBoard");
  return (
    <>
      {onEdit && (
        <ActionButton
          variant="outline"
          onClick={() => {
            onEdit(item.id);
          }}
          label={t("card.edit")}
        >
          <EditIcon className="h-3 w-3" />
        </ActionButton>
      )}
      {onDelete && !publishedLocked && <DeleteAction id={item.id} onDelete={onDelete} />}
    </>
  );
}

export function ItemCardActions(props: ItemCardActionsProps): JSX.Element | null {
  const { item, locked } = props;
  if (locked) {
    return item.foreign === true ? (
      <div className="flex shrink-0 gap-1">
        <LockBadge authorName={item.author} variant="slim" />
      </div>
    ) : null;
  }
  return (
    <div className="flex min-w-0 max-w-full shrink-0 flex-wrap justify-end gap-1 md:flex-nowrap">
      <StatusActions {...props} />
      <EditDeleteActions {...props} />
    </div>
  );
}

export function PublishedRecordMarker(): JSX.Element {
  const t = useTranslations("leadBoard");
  return (
    <HintTooltip content={t("card.publishedTitle")} describedBy>
      <Badge tone="primary" className="w-fit shrink-0 border bg-[var(--color-card)] px-2">
        {t("card.published")}
      </Badge>
    </HintTooltip>
  );
}
