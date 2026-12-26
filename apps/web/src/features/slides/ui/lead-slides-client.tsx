"use client";

import type { RecordOmissionSummary } from "@weeklyreport/shared";
import {
  type JSX,
  type ReactElement,
  type ReactNode,
  type RefObject,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import type { AppLocale } from "../../../i18n/config";
import { type AppTranslator, useAppLocale, useTranslations } from "../../../i18n/provider";
import { PageState } from "../../../shared/ui/feedback/page-state/page-state";
import { RecordOmissionNotice } from "../../../shared/ui/feedback/record-omission-notice";
import { StaleDataNotice } from "../../../shared/ui/feedback/stale-data/stale-data-notice";
import { LEAD_REPORT_ROUTE } from "../../../shared/ui/navigation/nav-links/nav-links";
import type { CrossAuthorContentRow } from "../../report-sections";
import {
  layoutMeetingSlides,
  type MeetingSlide,
} from "../model/product-scope/meeting-slide-layout";
import { meetingProducts } from "../model/product-scope/meeting-slide-products";
import type { SectionSlideModel } from "../model/section-slide-contracts";
import { LeadSlidesDeckView } from "./lead/lead-slides-deck-view";
import { SlideEmptyState } from "./slide-article-grid/slide-empty-state";
import { SlideSkeleton } from "./slide-layout/slide-skeleton";
import type { SlideRowActivateHandler } from "./slide-row-marks/record-edit";
import type { LeadSlidesStale } from "./use-lead-slides-data/lead-slides-read-status";
import { useLeadSlidesData } from "./use-lead-slides-data/use-lead-slides-data";
import { useSlideInlineEditor } from "./use-lead-slides-data/use-slide-inline-editor";

interface LeadSlidesClientProps {
  readonly initialReportId?: string | null;
  readonly foreignContent: readonly CrossAuthorContentRow[] | undefined;
  readonly foreignContentPending: boolean;
  // Caller (lead-form header) can host the fullscreen button on the deck root.
  readonly deckRef?: RefObject<HTMLDivElement | null>;
  // The caller's button takes the focus back when the show closes.
  readonly fullscreenToggleRef?: RefObject<HTMLButtonElement | null>;
  // Lead-form-hosted path owns the fullscreen state; standalone the deck does.
  readonly isFullscreen?: boolean;
  readonly onToggle?: () => void;
  // Lead-form threads one useRecordVisibility instance for Mine vs Everyone; default Mine-only.
  readonly visibilityMode?: "mine" | "everyone";
  readonly visibilityHydrated?: boolean;
  // Reports whether an inline editor dialog is open, so the host can keep the
  // deck mounted after it leaves Slides mode instead of discarding the draft.
  readonly onEditorOpenChange?: ((open: boolean) => void) | undefined;
  // The host form already shows one stale-data notice for all its reads.
  readonly hideStaleNotice?: boolean | undefined;
}

interface DeckPlaceholderState extends Omit<LeadDeckErrorProps, "t"> {
  readonly isLoading: boolean;
  readonly isError: boolean;
  readonly hasTargetReport: boolean;
  readonly toolbar: Parameters<typeof SlideSkeleton>[0]["toolbar"];
}

interface LeadDeckErrorProps {
  readonly isRetrying: boolean;
  readonly onRetry: () => void;
  readonly reportId: string;
  readonly t: AppTranslator<"siteSlides">;
}

function LeadDeckError(props: LeadDeckErrorProps): ReactElement {
  const reportHref = props.reportId
    ? `${LEAD_REPORT_ROUTE}/${encodeURIComponent(props.reportId)}`
    : LEAD_REPORT_ROUTE;
  return (
    <PageState
      title={props.t("empty.leadLoadErrorTitle")}
      titleAs="h2"
      description={props.t("empty.leadLoadErrorMessage")}
      retry={{
        label: props.t("empty.retry"),
        pendingLabel: props.t("empty.retrying"),
        retrying: props.isRetrying,
        onRetry: props.onRetry,
      }}
      links={[{ href: reportHref, label: props.t("empty.openReport") }]}
    />
  );
}

// What renders instead of the deck; `null` means the deck itself is ready.
function deckPlaceholder(
  state: DeckPlaceholderState,
  t: AppTranslator<"siteSlides">,
): ReactElement | null {
  if (state.isLoading) {
    return <SlideSkeleton toolbar={state.toolbar} />;
  }
  if (state.isError) {
    return (
      <LeadDeckError
        isRetrying={state.isRetrying}
        onRetry={state.onRetry}
        reportId={state.reportId}
        t={t}
      />
    );
  }
  if (!state.hasTargetReport) {
    return (
      <SlideEmptyState
        title={t("empty.noActiveSlideTitle")}
        message={t("empty.noActiveSlideMessage")}
      />
    );
  }
  return null;
}

interface LeadSlidesDeckArgs {
  readonly initialReportId: string | null;
  readonly foreignContent: readonly CrossAuthorContentRow[] | undefined;
  readonly foreignContentPending: boolean;
  readonly visibilityMode: "mine" | "everyone";
  readonly visibilityHydrated: boolean;
  readonly deckRef: RefObject<HTMLElement | null>;
}

interface LeadSlidesDeckState {
  readonly slides: readonly MeetingSlide[];
  readonly stale: LeadSlidesStale | null;
  readonly isEmpty: boolean;
  readonly retry: () => void;
  readonly hasOpenDialog: boolean;
  readonly recordOmissions: RecordOmissionSummary | undefined;
  readonly dialogs: ReactNode;
  readonly onRowActivate: SlideRowActivateHandler | undefined;
  readonly placeholder: ReactElement | null;
}

type LeadSlidesData = ReturnType<typeof useLeadSlidesData>;

function slideToolbarMode(inReportMode: boolean): Parameters<typeof SlideSkeleton>[0]["toolbar"] {
  return inReportMode ? "none" : "fullscreen";
}

function leadDeckPlaceholder(
  leadSlides: LeadSlidesData,
  t: AppTranslator<"siteSlides">,
): ReactElement | null {
  return deckPlaceholder(
    {
      isLoading: leadSlides.isLoading,
      isError: leadSlides.isError,
      hasTargetReport: Boolean(leadSlides.targetReportId),
      isRetrying: leadSlides.isRetrying,
      onRetry: leadSlides.retry,
      reportId: leadSlides.targetReportId,
      toolbar: slideToolbarMode(leadSlides.inReportMode),
    },
    t,
  );
}

function layoutLeadSlides(
  slides: readonly SectionSlideModel[],
  locale: AppLocale,
): readonly MeetingSlide[] {
  return layoutMeetingSlides(slides.flatMap((slide) => meetingProducts(slide, "product", locale)));
}

// Slides, inline-edit dialogs and the placeholder that replaces the deck.
function useLeadSlidesDeck(args: LeadSlidesDeckArgs): LeadSlidesDeckState {
  const t = useTranslations("siteSlides");
  const locale = useAppLocale();
  const leadSlides = useLeadSlidesData(args);
  const inlineEditor = useSlideInlineEditor({
    section: leadSlides.section,
    formData: leadSlides.formData,
    canInlineEdit: leadSlides.canInlineEdit,
    refetchSection: leadSlides.refetchSection,
    restoreFocusFallbackRef: args.deckRef,
  });
  // The lead's own deck keeps report order and names no lead on a slide.
  const slides = useMemo(
    () => layoutLeadSlides(leadSlides.slides, locale),
    [leadSlides.slides, locale],
  );
  return {
    slides,
    stale: leadSlides.stale,
    // "No report to show" comes from loaded reads, so it stays under the notice.
    isEmpty: !leadSlides.isLoading && !leadSlides.isError && !leadSlides.targetReportId,
    retry: leadSlides.retry,
    hasOpenDialog: inlineEditor.hasOpenDialog,
    recordOmissions: leadSlides.recordOmissions,
    dialogs: inlineEditor.dialogs,
    onRowActivate: inlineEditor.onRowActivate,
    placeholder: leadDeckPlaceholder(leadSlides, t),
  };
}

function useEditorOpenSync(open: boolean, onChange: ((open: boolean) => void) | undefined): void {
  useEffect(() => {
    onChange?.(open);
    // An unmounted deck has no editor; without this a stale "open" flag would
    // make the host hold a fresh, closed editor.
    return () => onChange?.(false);
  }, [open, onChange]);
}

interface LeadStaleNoticeProps {
  readonly stale: LeadSlidesStale | null;
  readonly hidden: boolean;
  readonly onRetry: () => void;
}

function LeadStaleNotice(props: LeadStaleNoticeProps): JSX.Element | null {
  if (!props.stale || props.hidden) return null;
  return (
    <StaleDataNotice
      updatedAt={props.stale.updatedAt}
      retrying={props.stale.isRetrying}
      onRetry={props.onRetry}
    />
  );
}

interface LeadSlidesReadyProps {
  readonly deck: LeadSlidesDeckState;
  readonly staleNotice: ReactElement | null;
  readonly deckRef: RefObject<HTMLDivElement | null>;
  readonly toggleRef: RefObject<HTMLButtonElement | null>;
  readonly fullscreen: {
    readonly isFullscreen: boolean | undefined;
    readonly onToggle: (() => void) | undefined;
  };
  readonly selectedKey: string | null;
  readonly onSelect: (key: string) => void;
}

function LeadSlidesReady(props: LeadSlidesReadyProps): JSX.Element {
  return (
    <>
      {props.staleNotice}
      {props.deck.recordOmissions === undefined ? null : (
        <RecordOmissionNotice summary={props.deck.recordOmissions} />
      )}
      <LeadSlidesDeckView
        deckRef={props.deckRef}
        toggleRef={props.toggleRef}
        fullscreen={props.fullscreen}
        deck={props.deck}
        selectedKey={props.selectedKey}
        onSelect={props.onSelect}
      />
    </>
  );
}

interface LeadSlidesClientState {
  readonly selectedKey: string | null;
  readonly setSelectedKey: (key: string) => void;
  readonly internalDeckRef: RefObject<HTMLDivElement | null>;
  readonly toggleButtonRef: RefObject<HTMLButtonElement | null>;
  readonly deck: LeadSlidesDeckState;
}

function useLeadSlidesClientState(props: LeadSlidesClientProps): LeadSlidesClientState {
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const internalDeckRef = useRef<HTMLDivElement>(null);
  const toggleButtonRef = useRef<HTMLButtonElement>(null);
  const deck = useLeadSlidesDeck({
    initialReportId: props.initialReportId ?? null,
    foreignContent: props.foreignContent,
    foreignContentPending: props.foreignContentPending,
    visibilityMode: props.visibilityMode ?? "mine",
    visibilityHydrated: props.visibilityHydrated ?? false,
    deckRef: props.deckRef ?? internalDeckRef,
  });
  useEditorOpenSync(deck.hasOpenDialog, props.onEditorOpenChange);
  return { selectedKey, setSelectedKey, internalDeckRef, toggleButtonRef, deck };
}

interface LeadSlidesPlaceholderProps {
  readonly placeholder: ReactElement;
  readonly isEmpty: boolean;
  readonly staleNotice: ReactElement | null;
}

function LeadSlidesPlaceholder(props: LeadSlidesPlaceholderProps): JSX.Element {
  if (!props.isEmpty) return props.placeholder;
  return (
    <>
      {props.staleNotice}
      {props.placeholder}
    </>
  );
}

export function LeadSlidesClient(props: LeadSlidesClientProps): JSX.Element {
  const client = useLeadSlidesClientState(props);
  const { deck } = client;
  const staleNotice = (
    <LeadStaleNotice
      stale={deck.stale}
      hidden={props.hideStaleNotice ?? false}
      onRetry={deck.retry}
    />
  );
  if (deck.placeholder !== null)
    return (
      <LeadSlidesPlaceholder
        placeholder={deck.placeholder}
        isEmpty={deck.isEmpty}
        staleNotice={staleNotice}
      />
    );
  return (
    <LeadSlidesReady
      deck={deck}
      staleNotice={staleNotice}
      deckRef={props.deckRef ?? client.internalDeckRef}
      toggleRef={props.fullscreenToggleRef ?? client.toggleButtonRef}
      fullscreen={{ isFullscreen: props.isFullscreen, onToggle: props.onToggle }}
      selectedKey={client.selectedKey}
      onSelect={client.setSelectedKey}
    />
  );
}
