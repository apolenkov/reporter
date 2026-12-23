import { Button } from "@weeklyreport/ui/components/ui/button";
import { TooltipProvider } from "@weeklyreport/ui/components/ui/sheet/tooltip";
import {
  ArrowLeft,
  ArrowRight,
  type LucideIcon,
  Maximize2,
  MessageSquare,
  Trash2,
} from "lucide-react";
import type { JSX } from "react";
import { toast } from "sonner";

import { type AppTranslator, useTranslations } from "../../../../i18n/provider";
import { useIsMac } from "../../../../shared/hooks/browser/use-is-mac";
import {
  ariaKeyshortcuts,
  formatShortcut,
  type ShortcutId,
} from "../../../../shared/lib/keyboard/shortcut-registry";
import { ReasonTooltip } from "../../../../shared/ui/report-shell/reason-tooltip";
import type { PanelProps } from "../overview-record-context/overview-record-context";

export function moveUnavailableReason(
  moveReason: string | undefined,
  dirty: boolean,
  canMove: boolean,
  t: AppTranslator<"leadOverview">,
): string | undefined {
  if (moveReason !== undefined) return moveReason;
  if (dirty) return t("rec.sf");
  if (!canMove) return t("rec.cm");
  return undefined;
}

export function RecordAction({
  label,
  Icon,
  reason,
  act,
  shortcutId,
}: {
  readonly label: string;
  readonly Icon: LucideIcon;
  readonly reason?: string | undefined;
  readonly act: (origin: HTMLButtonElement) => void;
  readonly shortcutId?: ShortcutId | undefined;
}): JSX.Element {
  const isMac = useIsMac();
  const keys = shortcutId ? formatShortcut(shortcutId, isMac) : null;
  return (
    <TooltipProvider delayDuration={200}>
      <ReasonTooltip reason={reason} hint={keys ? `${label} · ${keys}` : undefined}>
        <Button
          type="button"
          size="icon-sm"
          variant="ghost"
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
      </ReasonTooltip>
    </TooltipProvider>
  );
}
export function PanelActions({
  item,
  editor,
  openDiscussion,
  moveReason,
  dirty,
  deletion,
  cancel,
  save,
  askDelete,
  details,
}: Pick<PanelProps, "item" | "editor" | "openDiscussion" | "moveReason"> & {
  dirty: boolean;
  deletion: string | undefined;
  cancel: () => void;
  save: () => void;
  askDelete: () => void;
  details: (origin: HTMLButtonElement) => void;
}): JSX.Element {
  const t = useTranslations("leadOverview");
  const tc = useTranslations("common");
  return (
    <div className="flex flex-wrap items-center gap-1">
      <RecordAction
        label={t("sh.dc2", { count: item.comments.length })}
        Icon={MessageSquare}
        act={openDiscussion}
      />
      <RecordAction
        label={item.source === "next" ? t("sh.mt") : t("sh.mn")}
        Icon={item.source === "next" ? ArrowLeft : ArrowRight}
        reason={moveUnavailableReason(moveReason, dirty, editor.move != null, t)}
        act={() => editor.move?.()}
        shortcutId={item.source === "next" ? "movePrev" : "moveNext"}
      />
      <RecordAction label={t("sh.md")} Icon={Maximize2} act={details} />
      <RecordAction
        label={tc("actions.delete")}
        Icon={Trash2}
        act={askDelete}
        reason={editor.pending ? t("rec.ss") : deletion}
      />
      <Button variant="ghost" className="ml-auto" onClick={cancel}>
        {editor.failed ? t("sh.ds") : tc("actions.cancel")}
      </Button>
      <Button disabled={editor.pending} onClick={editor.failed ? editor.save : save}>
        {editor.failed ? tc("actions.retry") : tc("actions.save")}
      </Button>
    </div>
  );
}
