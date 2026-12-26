"use client";

import { useQuery } from "@tanstack/react-query";
import { Button } from "@weeklyreport/ui/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@weeklyreport/ui/components/ui/sheet/sheet";
import { TooltipProvider } from "@weeklyreport/ui/components/ui/sheet/tooltip";
import { MessageCircle, RefreshCw, Sparkles } from "lucide-react";
import { type JSX, type RefObject, useRef, useState } from "react";

import { type AppTranslator, useTranslations } from "../../../i18n/provider";
import { useTRPC } from "../../../shared/lib/trpc/trpc-context";
import { MENU_LINE_CLASS } from "../../../shared/ui/report-shell/menu-line";
import { ReasonTooltip } from "../../../shared/ui/report-shell/reason-tooltip";
import { ToolbarIconButton } from "../../../shared/ui/report-shell/segmented-toggle/toolbar-icon-button";
import { LeadReportAssistantBody } from "./lead-report-assistant-body";
import { LeadReportAssistantForm } from "./lead-report-assistant-form";
import {
  type LeadReportAssistantController,
  useLeadReportAssistantController,
} from "./use-lead-report-assistant-controller/use-lead-report-assistant-controller";

// Hover highlight is for actionable state only; aria-disabled stays neutral.
const ASSISTANT_TRIGGER_CLASS =
  "border-[var(--color-border)] bg-transparent text-[var(--color-foreground)] not-aria-disabled:hover:border-[var(--color-primary)] not-aria-disabled:hover:text-[var(--color-primary)]";

interface AssistantAvailabilityPresentation {
  readonly ariaLabel: string;
  readonly disabled: boolean;
  readonly title: string;
}

interface AvailabilityFacts {
  readonly isAvailable: boolean;
  readonly isChecking: boolean;
  readonly failed: boolean;
  readonly t: AppTranslator<"leadShell">;
}

function getAvailabilityPresentation({
  isAvailable,
  isChecking,
  failed,
  t,
}: AvailabilityFacts): AssistantAvailabilityPresentation {
  if (isChecking) {
    const checking = t("assistant.checking");
    return { ariaLabel: checking, disabled: true, title: checking };
  }
  if (isAvailable && !failed) {
    const open = t("assistant.open");
    return { ariaLabel: open, disabled: false, title: open };
  }
  return {
    ariaLabel: t("assistant.unavailable"),
    disabled: true,
    title: failed ? t("assistant.unavailableFailed") : t("assistant.notConfigured"),
  };
}

function AssistantSheetHeader() {
  const t = useTranslations("leadShell");
  return (
    <SheetHeader className="border-b border-[var(--color-border)] bg-[var(--color-surface-hover)] px-5 py-5 pr-14">
      <div className="flex items-center gap-2 text-[var(--color-primary)]">
        <Sparkles className="size-4" aria-hidden="true" />
        <span className="text-xs font-semibold uppercase tracking-[0.18em]">
          {t("assistant.eyebrow")}
        </span>
      </div>
      <SheetTitle className="text-xl tracking-tight">{t("assistant.title")}</SheetTitle>
      <SheetDescription>{t("assistant.description")}</SheetDescription>
    </SheetHeader>
  );
}

interface AssistantTriggerFacts {
  readonly t: AvailabilityFacts["t"];
  readonly presentation: AssistantAvailabilityPresentation;
  readonly isChecking: boolean;
}

// Plain functions, not components: ReasonTooltip clones props onto the element
// they return, so it must be the SheetTrigger itself.
function renderMenuLineTrigger({ presentation, isChecking, t }: AssistantTriggerFacts) {
  return (
    <SheetTrigger asChild>
      <Button
        type="button"
        variant="bare"
        busy={isChecking}
        reserveLabels={[t("assistant.open"), t("assistant.checking"), t("assistant.unavailable")]}
        aria-disabled={presentation.disabled || undefined}
        data-testid="lead-report-assistant-trigger"
        className={MENU_LINE_CLASS}
      >
        {presentation.ariaLabel}
      </Button>
    </SheetTrigger>
  );
}

function renderToolbarTrigger({ presentation, isChecking }: AssistantTriggerFacts) {
  return (
    <SheetTrigger asChild>
      <ToolbarIconButton
        aria-label={presentation.ariaLabel}
        busy={isChecking}
        aria-disabled={presentation.disabled || undefined}
        data-testid="lead-report-assistant-trigger"
        hintOpenOnClick={false}
        title={presentation.disabled ? "" : undefined}
        className={ASSISTANT_TRIGGER_CLASS}
      >
        {isChecking ? null : <MessageCircle className="size-4" aria-hidden="true" />}
      </ToolbarIconButton>
    </SheetTrigger>
  );
}

function AvailabilityRetryButton({
  isFetching,
  onRetry,
}: {
  readonly isFetching: boolean;
  readonly onRetry: () => void;
}) {
  const t = useTranslations("leadShell");
  const label = t("assistant.retryCheck");
  return (
    <ToolbarIconButton
      aria-label={label}
      busy={isFetching}
      disabled={isFetching}
      onClick={onRetry}
      title={label}
      className="border-[var(--color-border)] bg-transparent text-[var(--color-foreground)] hover:border-[var(--color-primary)] hover:text-[var(--color-primary)]"
    >
      {isFetching ? null : <RefreshCw className="size-4" aria-hidden="true" />}
    </ToolbarIconButton>
  );
}

function useAssistantAvailability() {
  const t = useTranslations("leadShell");
  const trpc = useTRPC();
  const availability = useQuery(trpc.ai.availability.queryOptions());
  const presentation = getAvailabilityPresentation({
    isAvailable: availability.data?.availability === "available",
    isChecking: availability.isPending,
    // A failed repeat of a known answer keeps that answer; the quiet retry beside
    // the trigger is all the screen adds, so the page grows no second message.
    failed: availability.isError && availability.data === undefined,
    t,
  });
  return { availability, presentation };
}

interface AssistantSheetProps {
  readonly controller: LeadReportAssistantController;
  readonly questionRef: RefObject<HTMLTextAreaElement | null>;
}

function AssistantSheetContent({ controller, questionRef }: AssistantSheetProps) {
  return (
    <SheetContent
      side="right"
      showCloseButton
      className="w-[min(100vw,34rem)] max-w-none gap-0 border-[var(--color-border)] bg-[var(--color-background)] p-0"
    >
      <AssistantSheetHeader />

      <LeadReportAssistantBody
        outcome={controller.outcome}
        isBusy={controller.isBusy}
        isError={controller.isError}
        showResult={controller.showResult}
        onClarification={controller.handleClarification}
        onEditQuestion={() => questionRef.current?.focus()}
        onRetry={controller.handleRetry}
      />
      <LeadReportAssistantForm
        question={controller.question}
        questionRef={questionRef}
        isBusy={controller.isBusy}
        onQuestionChange={controller.setQuestion}
        onSubmit={controller.handleSubmit}
      />
    </SheetContent>
  );
}

interface AssistantSheetOwnProps {
  readonly presentation: AssistantAvailabilityPresentation;
  readonly isChecking: boolean;
  readonly asMenuLine: boolean;
}

function AssistantSheet({ presentation, isChecking, asMenuLine }: AssistantSheetOwnProps) {
  const [open, setOpen] = useState(false);
  const questionRef = useRef<HTMLTextAreaElement>(null);
  const controller = useLeadReportAssistantController();
  const t = useTranslations("leadShell");
  const renderTrigger = asMenuLine ? renderMenuLineTrigger : renderToolbarTrigger;

  // aria-disabled keeps the trigger focusable so its reason stays reachable;
  // the sheet therefore must not open while unavailable.
  const handleOpenChange = (nextOpen: boolean) => {
    if (nextOpen && presentation.disabled) return;
    setOpen(nextOpen);
  };

  return (
    <Sheet open={open} onOpenChange={handleOpenChange}>
      <TooltipProvider>
        <ReasonTooltip reason={presentation.disabled ? presentation.title : undefined}>
          {renderTrigger({ presentation, isChecking, t })}
        </ReasonTooltip>
      </TooltipProvider>
      <AssistantSheetContent controller={controller} questionRef={questionRef} />
    </Sheet>
  );
}

export function LeadReportAssistant({
  asMenuLine = false,
}: {
  /** A line of text for a menu instead of the toolbar icon. */
  readonly asMenuLine?: boolean | undefined;
}): JSX.Element {
  const { availability, presentation } = useAssistantAvailability();
  return (
    <div
      className={asMenuLine ? "flex min-w-0 items-center gap-1" : "inline-flex items-center gap-1"}
    >
      <AssistantSheet
        presentation={presentation}
        isChecking={availability.isPending}
        asMenuLine={asMenuLine}
      />
      {/* Any failed check offers its quiet repeat, also over a kept older answer. */}
      {availability.isError && (
        <AvailabilityRetryButton
          isFetching={availability.isFetching}
          onRetry={() => void availability.refetch()}
        />
      )}
    </div>
  );
}
