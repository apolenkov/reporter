"use client";

import type { ComponentType, ReactNode } from "react";
import type { JSX } from "react";

import { type AppTranslator, useTranslations } from "../../../i18n/provider";
import { CheckIcon, DeleteIcon, EditIcon } from "../../../shared/ui/icons/action-icons";
import { LockBadge } from "../../../shared/ui/report-shell/lock-badge";
import type { KanbanItem } from "../model/status-overview-next-step/types";
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  PauseIcon,
} from "./item-card-status-icons/item-card-status-icons";

// Shared square icon-button shell; the two variants differ only in hover state.
const ACTION_BUTTON_BASE =
  "flex h-[var(--toolbar-control-h)] w-[var(--toolbar-control-h)] shrink-0 items-center justify-center rounded border border-[var(--color-muted)] bg-[var(--color-card)] text-[var(--color-muted-foreground)] transition-colors";
const NEUTRAL_ACTION_CLASS = `${ACTION_BUTTON_BASE} hover:bg-[var(--color-surface-hover)] hover:text-[var(--color-foreground)]`;
const DESTRUCTIVE_ACTION_CLASS = `${ACTION_BUTTON_BASE} hover:border-[color-mix(in_srgb,var(--color-destructive)_20%,transparent)] hover:bg-[var(--color-status-blocked-bg)] hover:text-[var(--color-destructive)]`;

function ActionButton({
  className,
  onClick,
  label,
  title,
  children,
}: {
  readonly className: string;
  readonly onClick: () => void;
  readonly label: string;
  readonly title?: string;
  readonly children: ReactNode;
}) {
  return (
    <button type="button" className={className} onClick={onClick} aria-label={label} title={title}>
      {children}
    </button>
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
  readonly className: string;
  readonly Icon: ComponentType<{ readonly className?: string }>;
}

interface StatusAction extends ActionBase {
  readonly label: string;
  readonly title: string;
  readonly onAct: (id: string) => void;
}

const MOVE_TO_CURRENT_BASE: ActionBase = {
  className: NEUTRAL_ACTION_CLASS,
  Icon: ArrowLeftIcon,
};
const PAUSE_BASE: ActionBase = { className: NEUTRAL_ACTION_CLASS, Icon: PauseIcon };
const MARK_COMPLETE_BASE: ActionBase = {
  className: `${NEUTRAL_ACTION_CLASS} hover:text-[var(--color-primary)]`,
  Icon: CheckIcon,
};
const MOVE_TO_NEXT_BASE: ActionBase = { className: NEUTRAL_ACTION_CLASS, Icon: ArrowRightIcon };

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
      {statusActions(props, t).map(({ label, title, className, Icon, onAct }) => (
        <ActionButton
          key={label}
          className={className}
          onClick={() => onAct(props.item.id)}
          label={label}
          title={title}
        >
          <Icon className="h-3 w-3" />
        </ActionButton>
      ))}
    </>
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
          className={NEUTRAL_ACTION_CLASS}
          onClick={() => onEdit(item.id)}
          label={t("card.edit")}
        >
          <EditIcon className="h-3 w-3" />
        </ActionButton>
      )}
      {onDelete && !publishedLocked && (
        <ActionButton
          className={DESTRUCTIVE_ACTION_CLASS}
          onClick={() => onDelete(item.id)}
          label={t("card.delete")}
        >
          <DeleteIcon className="h-3 w-3" />
        </ActionButton>
      )}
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
    <span
      className="inline-flex w-fit shrink-0 items-center rounded-[var(--radius-pill)] border border-[var(--color-primary)]/40 bg-[var(--color-card)] px-2 py-0.5 text-xs font-semibold text-[var(--color-primary)]"
      title={t("card.publishedTitle")}
    >
      {t("card.published")}
    </span>
  );
}
