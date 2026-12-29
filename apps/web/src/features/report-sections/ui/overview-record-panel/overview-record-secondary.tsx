import { Button } from "@weeklyreport/ui/components/ui/button";
import { Sheet, SheetContent, SheetTitle } from "@weeklyreport/ui/components/ui/sheet/sheet";
import { TooltipProvider } from "@weeklyreport/ui/components/ui/sheet/tooltip";
import { ArrowLeft, ArrowRight, MessageSquare, Trash2 } from "lucide-react";
import type { JSX, RefObject } from "react";
import { toast } from "sonner";

import { type AppTranslator, useTranslations } from "../../../../i18n/provider";
import { usePhone } from "../../../../shared/hooks/viewport/use-phone";
import { ReasonTooltip } from "../../../../shared/ui/report-shell/reason-tooltip";
import { UNAVAILABLE_ARROW_CLASS } from "../../../../shared/ui/report-shell/unavailable-arrow";
import type { StatusOverviewItem } from "../../model/status-overview-next-step/status-overview";
import { ItemCommentsView } from "../item-card-status-icons/item-comments-view";
import { RecordAction } from "../item-inline-editor/overview-record-actions";
import { moveOnWeekShortcut } from "../overview-record-context/overview-record-shortcut";
import { PhoneWindowPage } from "../phone/phone-window";
import { OverviewRecordSurface } from "./overview-record-surface";
function UnavailableSave({ reason }: { readonly reason: string }) {
  const tc = useTranslations("common");
  return (
    <TooltipProvider>
      <ReasonTooltip reason={reason}>
        <Button onUnavailable={() => toast.info(reason)} aria-disabled>
          {tc("actions.save")}
        </Button>
      </ReasonTooltip>
    </TooltipProvider>
  );
}

function unavailableActions(
  next: boolean,
  t: AppTranslator<"leadOverview">,
  tc: AppTranslator<"common">,
) {
  return [
    [next ? t("sh.mt") : t("sh.mn"), next ? ArrowLeft : ArrowRight, next ? "movePrev" : "moveNext"],
    [tc("actions.delete"), Trash2, undefined],
  ] as const;
}

// The editing actions of a read-only record stay visible and say why they are off.
function UnavailableActions({ source }: { readonly source: StatusOverviewItem["source"] }) {
  const t = useTranslations("leadOverview");
  const tc = useTranslations("common");
  const reason = t("rec.pd");
  const actions = unavailableActions(source === "next", t, tc);
  return (
    <div
      role="presentation"
      className="contents"
      onKeyDown={(event) => {
        moveOnWeekShortcut(event, { source, reason, move: () => undefined }, t);
      }}
    >
      {actions.map(([label, Icon, shortcutId]) => (
        <RecordAction
          key={label}
          label={label}
          Icon={Icon}
          reason={reason}
          className={UNAVAILABLE_ARROW_CLASS}
          act={() => undefined}
          shortcutId={shortcutId}
        />
      ))}
      <UnavailableSave reason={reason} />
    </div>
  );
}

interface ReadOnlyPanelProps {
  item: StatusOverviewItem;
  trigger: RefObject<HTMLButtonElement | null>;
  closePanel: () => void;
  submitted: boolean;
  discussion: boolean;
  openDiscussion: () => void;
}

function closeReadOnlyPanel({ closePanel, trigger }: Readonly<ReadOnlyPanelProps>) {
  closePanel();
  // The modal still traps focus until the close has committed.
  queueMicrotask(() => {
    trigger.current?.focus();
  });
}

function ReadOnlyContent(props: Readonly<ReadOnlyPanelProps> & { readonly close: () => void }) {
  const { item, submitted, openDiscussion, close } = props;
  const phone = usePhone();
  const t = useTranslations("leadOverview");
  const tc = useTranslations("common");
  const content = (
    <>
      <p className="min-w-0 whitespace-pre-wrap wrap-anywhere">{item.text}</p>
      <div className="flex flex-wrap items-center gap-2">
        <RecordAction
          label={t("sh.dc2", { count: item.comments.length })}
          Icon={MessageSquare}
          act={openDiscussion}
        />
        {!submitted && <UnavailableActions source={item.source} />}
        {!phone && (
          <Button type="button" variant="ghost" size="touch" className="ms-auto" onClick={close}>
            {tc("actions.close")}
          </Button>
        )}
      </div>
    </>
  );
  if (!phone) return content;
  return (
    <PhoneWindowPage title={t("ph.record")} onClose={close}>
      {content}
    </PhoneWindowPage>
  );
}

export function ReadOnlyPanel(props: Readonly<ReadOnlyPanelProps>): JSX.Element {
  const close = () => {
    closeReadOnlyPanel(props);
  };
  return (
    <OverviewRecordSurface
      trigger={props.trigger}
      nested={props.discussion}
      dirty={false}
      close={props.closePanel}
      cancel={close}
    >
      <ReadOnlyContent {...props} close={close} />
    </OverviewRecordSurface>
  );
}

// An enabled comment box takes focus first; otherwise the sheet heading does.
function focusDiscussionStart(event: Event) {
  event.preventDefault();
  if (event.target instanceof HTMLElement)
    (
      event.target.querySelector<HTMLElement>("textarea:enabled") ??
      event.target.querySelector<HTMLElement>("h2")
    )?.focus();
}

function ignoreComposingEscape(event: KeyboardEvent) {
  if (event.isComposing) event.preventDefault();
}

function returnFocus(
  event: Event,
  origin: RefObject<HTMLElement | null>,
  heading: HTMLElement | null | undefined,
) {
  event.preventDefault();
  const target = origin.current?.isConnected ? origin.current : heading;
  target?.focus();
}

function sectionHeading(origin: RefObject<HTMLElement | null>) {
  return origin.current
    ?.closest("section")
    ?.querySelector<HTMLElement>("[data-overview-focus-heading]");
}

interface RecordDiscussionProps {
  item: StatusOverviewItem;
  setDiscussion: (open: boolean) => void;
  origin: RefObject<HTMLElement | null>;
  id: string;
}

export function RecordDiscussion(props: Readonly<RecordDiscussionProps>): JSX.Element {
  const { item, setDiscussion, origin, id } = props;
  const t = useTranslations("leadOverview");
  const heading = sectionHeading(origin);
  return (
    <Sheet open onOpenChange={setDiscussion}>
      <SheetContent
        aria-describedby={undefined}
        showCloseButton={false}
        className="bg-popover p-4 max-sm:w-full"
        onOpenAutoFocus={focusDiscussionStart}
        onEscapeKeyDown={ignoreComposingEscape}
        onCloseAutoFocus={(event) => {
          returnFocus(event, origin, heading);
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
