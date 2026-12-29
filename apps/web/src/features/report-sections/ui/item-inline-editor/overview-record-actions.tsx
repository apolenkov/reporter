import { Button } from "@weeklyreport/ui/components/ui/button";
import { TooltipProvider } from "@weeklyreport/ui/components/ui/sheet/tooltip";
import { ArrowLeft, ArrowRight, type LucideIcon, MessageSquare, Trash2 } from "lucide-react";
import type { JSX } from "react";
import { toast } from "sonner";

import { type AppTranslator, useTranslations } from "../../../../i18n/provider";
import { useIsMac } from "../../../../shared/hooks/browser/use-is-mac";
import { usePhone } from "../../../../shared/hooks/viewport/use-phone";
import {
  ariaKeyshortcuts,
  formatShortcut,
  type ShortcutId,
} from "../../../../shared/lib/keyboard/shortcut-registry";
import { ReasonTooltip } from "../../../../shared/ui/report-shell/reason-tooltip";
import { UNAVAILABLE_ARROW_CLASS } from "../../../../shared/ui/report-shell/unavailable-arrow";
import type { PanelProps } from "../overview-record-context/overview-record-context";

export function moveUnavailableReason(
  t: AppTranslator<"leadOverview">,
  {
    moveReason,
    dirty,
    canMove,
  }: { moveReason: string | undefined; dirty: boolean; canMove: boolean },
): string | undefined {
  if (moveReason !== undefined) return moveReason;
  if (dirty) return t("rec.sf");
  if (!canMove) return t("rec.cm");
  return undefined;
}

interface RecordActionProps {
  readonly label: string;
  readonly Icon: LucideIcon;
  readonly className?: string;
  readonly reason?: string | undefined;
  readonly act: (origin: HTMLButtonElement) => void;
  readonly shortcutId?: ShortcutId | undefined;
}

// A function, not a component: the tooltip hands its trigger props to the button itself.
function renderActionButton(
  { label, Icon, reason, act, shortcutId, className }: RecordActionProps,
  keys: string | null,
) {
  return (
    <Button
      type="button"
      size="icon-sm"
      variant="ghost"
      className={className}
      aria-label={label}
      title={reason || keys ? undefined : label}
      aria-keyshortcuts={shortcutId ? ariaKeyshortcuts(shortcutId) : undefined}
      aria-disabled={!!reason}
      onUnavailable={() => toast.info(reason)}
      onClick={(event) => {
        act(event.currentTarget);
      }}
    >
      <Icon aria-hidden="true" />
    </Button>
  );
}

/** A phone names the action in words. */
function PhoneActionLine({ label, Icon, reason, act }: RecordActionProps) {
  return (
    <Button
      type="button"
      variant="bare"
      aria-disabled={!!reason}
      onUnavailable={() => toast.info(reason)}
      onClick={(event) => {
        act(event.currentTarget);
      }}
      className="flex min-h-11 w-full min-w-0 items-center gap-3 text-left text-sm"
    >
      <Icon aria-hidden="true" className="size-5 shrink-0" />
      <span className="min-w-0 wrap-anywhere">{label}</span>
    </Button>
  );
}

export function RecordAction(props: RecordActionProps): JSX.Element {
  const { label, reason, shortcutId } = props;
  const phone = usePhone();
  const isMac = useIsMac();
  if (phone) return <PhoneActionLine {...props} />;
  const keys = shortcutId ? formatShortcut(shortcutId, isMac) : null;
  return (
    <TooltipProvider delayDuration={200}>
      <ReasonTooltip reason={reason} hint={keys ? `${label} · ${keys}` : undefined}>
        {renderActionButton(props, keys)}
      </ReasonTooltip>
    </TooltipProvider>
  );
}

type PanelActionsProps = Pick<PanelProps, "item" | "editor" | "openDiscussion" | "moveReason"> & {
  dirty: boolean;
  deletion: string | undefined;
  cancel: () => void;
  save: () => void;
  askDelete: () => void;
};

function MoveAction({
  item,
  editor,
  moveReason,
  dirty,
}: Readonly<Pick<PanelActionsProps, "item" | "editor" | "moveReason" | "dirty">>) {
  const t = useTranslations("leadOverview");
  const next = item.source === "next";
  return (
    <RecordAction
      label={next ? t("sh.mt") : t("sh.mn")}
      Icon={next ? ArrowLeft : ArrowRight}
      className={UNAVAILABLE_ARROW_CLASS}
      reason={moveUnavailableReason(t, { moveReason, dirty, canMove: editor.move != null })}
      act={() => editor.move?.()}
      shortcutId={next ? "movePrev" : "moveNext"}
    />
  );
}

function SubmitActions({
  editor,
  cancel,
  save,
}: Readonly<Pick<PanelActionsProps, "editor" | "cancel" | "save">>) {
  const t = useTranslations("leadOverview");
  const tc = useTranslations("common");
  return (
    <>
      <Button variant="ghost" className="ml-auto" onClick={cancel}>
        {editor.failed ? t("sh.ds") : tc("actions.cancel")}
      </Button>
      <Button disabled={editor.pending} onClick={editor.failed ? editor.save : save}>
        {editor.failed ? tc("actions.retry") : tc("actions.save")}
      </Button>
    </>
  );
}

type RecordToolsProps = Pick<
  PanelActionsProps,
  "item" | "editor" | "openDiscussion" | "moveReason" | "deletion" | "askDelete" | "dirty"
>;

/** The comments, the move in one press and Delete. */
export function RecordTools(props: Readonly<RecordToolsProps>): JSX.Element {
  const { item, editor, openDiscussion, deletion, askDelete } = props;
  const t = useTranslations("leadOverview");
  const tc = useTranslations("common");
  return (
    <>
      <RecordAction
        label={t("sh.dc2", { count: item.comments.length })}
        Icon={MessageSquare}
        act={openDiscussion}
      />
      <MoveAction {...props} />
      <RecordAction
        label={tc("actions.delete")}
        Icon={Trash2}
        className={UNAVAILABLE_ARROW_CLASS}
        act={askDelete}
        reason={editor.pending ? t("rec.ss") : deletion}
      />
    </>
  );
}

export function PanelActions(props: PanelActionsProps): JSX.Element {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <RecordTools {...props} />
      <SubmitActions {...props} />
    </div>
  );
}
