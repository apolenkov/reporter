import { Button } from "@weeklyreport/ui/components/ui/button";
import { Sheet, SheetContent, SheetTitle } from "@weeklyreport/ui/components/ui/sheet/sheet";
import { TooltipProvider } from "@weeklyreport/ui/components/ui/sheet/tooltip";
import { ArrowRight, Maximize2, MessageSquare, Trash2 } from "lucide-react";
import type { RefObject } from "react";
import type { JSX } from "react";
import { toast } from "sonner";

import { useTranslations } from "../../../../i18n/provider";
import { ReasonTooltip } from "../../../../shared/ui/report-shell/reason-tooltip";
import type { StatusOverviewItem } from "../../model/status-overview-next-step/status-overview";
import { ItemCommentsView } from "../item-card-status-icons/item-comments-view";
import { RecordAction } from "../item-inline-editor/overview-record-actions";
import { moveOnWeekShortcut } from "./overview-record-shortcut";
import { OverviewRecordSurface } from "./overview-record-surface";
export function ReadOnlyPanel({
  item,
  trigger,
  closePanel,
  submitted,
  discussion,
  openDiscussion,
}: {
  item: StatusOverviewItem;
  trigger: RefObject<HTMLButtonElement | null>;
  closePanel: () => void;
  submitted: boolean;
  discussion: boolean;
  openDiscussion: () => void;
}): JSX.Element {
  const t = useTranslations("leadOverview");
  const tc = useTranslations("common");
  const close = () => {
    closePanel();
    trigger.current?.focus();
  };
  const reason = t("rec.pd");
  return (
    <OverviewRecordSurface
      trigger={trigger}
      nested={discussion}
      dirty={false}
      close={closePanel}
      cancel={close}
    >
      <p className="whitespace-pre-wrap">{item.text}</p>
      <RecordAction
        label={t("sh.dc2", { count: item.comments.length })}
        Icon={MessageSquare}
        act={openDiscussion}
      />
      {!submitted && (
        <div
          role="presentation"
          className="contents"
          onKeyDown={(event) => {
            moveOnWeekShortcut(event, { source: item.source, reason, move: () => undefined }, t);
          }}
        >
          {(
            [
              [
                item.source === "next" ? t("sh.mt") : t("sh.mn"),
                ArrowRight,
                item.source === "next" ? "movePrev" : "moveNext",
              ],
              [t("sh.md"), Maximize2, undefined],
              [tc("actions.delete"), Trash2, undefined],
            ] as const
          ).map(([label, Icon, shortcutId]) => (
            <RecordAction
              key={label}
              label={label}
              Icon={Icon}
              reason={reason}
              act={() => undefined}
              shortcutId={shortcutId}
            />
          ))}
          <TooltipProvider>
            <ReasonTooltip reason={reason}>
              <Button onUnavailable={() => toast.info(reason)} aria-disabled>
                {tc("actions.save")}
              </Button>
            </ReasonTooltip>
          </TooltipProvider>
        </div>
      )}
      <Button type="button" variant="ghost" onClick={close}>
        {tc("actions.close")}
      </Button>
    </OverviewRecordSurface>
  );
}
export function RecordDiscussion({
  item,
  setDiscussion,
  origin,
  id,
}: {
  item: StatusOverviewItem;
  setDiscussion: (open: boolean) => void;
  origin: RefObject<HTMLElement | null>;
  id: string;
}): JSX.Element {
  const t = useTranslations("leadOverview");
  const heading = origin.current
    ?.closest("section")
    ?.querySelector<HTMLElement>("[data-overview-focus-heading]");
  return (
    <Sheet open onOpenChange={setDiscussion}>
      <SheetContent
        aria-describedby={undefined}
        showCloseButton={false}
        className="p-4"
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          if (event.target instanceof HTMLElement)
            (
              event.target.querySelector<HTMLElement>("textarea:enabled") ??
              event.target.querySelector<HTMLElement>("h2")
            )?.focus();
        }}
        onEscapeKeyDown={(event) => {
          if (event.isComposing) event.preventDefault();
        }}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          const target = origin.current?.isConnected ? origin.current : heading;
          target?.focus();
        }}
      >
        <SheetTitle tabIndex={-1}>{t("rec.d")}</SheetTitle>
        <ItemCommentsView
          id={id}
          item={item}
          onClose={() => {
            setDiscussion(false);
          }}
        />
      </SheetContent>
    </Sheet>
  );
}
