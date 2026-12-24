"use client";

import {
  type JSX,
  type ReactElement,
  type RefObject,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import { type AppTranslator, useAppLocale, useTranslations } from "../../../i18n/provider";
import { PageState } from "../../../shared/ui/feedback/page-state/page-state";
import { RecordOmissionNotice } from "../../../shared/ui/feedback/record-omission-notice";
import { StaleDataNotice } from "../../../shared/ui/feedback/stale-data/stale-data-notice";
import { LEAD_REPORT_ROUTE } from "../../../shared/ui/navigation/nav-links/nav-links";
import type { CrossAuthorContentRow } from "../../report-sections";
import { layoutMeetingSlides } from "../model/product-scope/meeting-slide-layout";
import { meetingProducts } from "../model/product-scope/meeting-slide-products";
import { LeadSlidesDeckView } from "./lead/lead-slides-deck-view";
import { SlideEmptyState } from "./slide-article-grid/slide-empty-state";
import { SlideSkeleton } from "./slide-layout/slide-skeleton";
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

// What renders instead of the deck; `null` means the deck itself is ready.
function deckPlaceholder(
  state: {
    readonly isLoading: boolean;
    readonly isError: boolean;
    readonly hasTargetReport: boolean;
    readonly isRetrying: boolean;
    readonly onRetry: () => void;
    readonly reportId: string;
    readonly toolbar: Parameters<typeof SlideSkeleton>[0]["toolbar"];
  },
  t: AppTranslator<"siteSlides">,
): ReactElement | null {
  if (state.isLoading) {
    return <SlideSkeleton toolbar={state.toolbar} />;
  }
  if (state.isError) {
    return (
      <PageState
        title={t("empty.leadLoadErrorTitle")}
        titleAs="h2"
        description={t("empty.leadLoadErrorMessage")}
        retry={{
          label: state.isRetrying ? t("empty.retrying") : t("empty.retry"),
          retrying: state.isRetrying,
          onRetry: state.onRetry,
        }}
        links={[
          {
            href: state.reportId
              ? `${LEAD_REPORT_ROUTE}/${encodeURIComponent(state.reportId)}`
              : LEAD_REPORT_ROUTE,
            label: t("empty.openReport"),
          },
        ]}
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

// Slides, inline-edit dialogs and the placeholder that replaces the deck.
function useLeadSlidesDeck({
  initialReportId,
  foreignContent,
  foreignContentPending,
  visibilityMode,
  visibilityHydrated,
  deckRef,
}: {
  readonly initialReportId: string | null;
  readonly foreignContent: readonly CrossAuthorContentRow[] | undefined;
  readonly foreignContentPending: boolean;
  readonly visibilityMode: "mine" | "everyone";
  readonly visibilityHydrated: boolean;
  readonly deckRef: RefObject<HTMLElement | null>;
}) {
  const t = useTranslations("siteSlides");
  const locale = useAppLocale();
  const leadSlides = useLeadSlidesData({
    initialReportId,
    foreignContent,
    foreignContentPending,
    visibilityMode,
    visibilityHydrated,
  });
  const inlineEditor = useSlideInlineEditor({
    section: leadSlides.section,
    formData: leadSlides.formData,
    canInlineEdit: leadSlides.canInlineEdit,
    refetchSection: leadSlides.refetchSection,
    restoreFocusFallbackRef: deckRef,
  });
  // The lead's own deck keeps report order and names no lead on a slide.
  const slides = useMemo(
    () =>
      layoutMeetingSlides(
        leadSlides.slides.flatMap((slide) => meetingProducts(slide, "product", locale)),
      ),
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
    placeholder: deckPlaceholder(
      {
        isLoading: leadSlides.isLoading,
        isError: leadSlides.isError,
        hasTargetReport: Boolean(leadSlides.targetReportId),
        isRetrying: leadSlides.isRetrying,
        onRetry: leadSlides.retry,
        reportId: leadSlides.targetReportId,
        toolbar: leadSlides.inReportMode ? ("none" as const) : ("fullscreen" as const),
      },
      t,
    ),
  };
}

export function LeadSlidesClient({
  initialReportId = null,
  foreignContent,
  foreignContentPending,
  deckRef: externalDeckRef,
  fullscreenToggleRef,
  isFullscreen: externalIsFullscreen,
  onToggle: externalOnToggle,
  visibilityMode = "mine",
  visibilityHydrated = false,
  onEditorOpenChange,
  hideStaleNotice = false,
}: LeadSlidesClientProps): JSX.Element {
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const internalDeckRef = useRef<HTMLDivElement>(null);
  const toggleButtonRef = useRef<HTMLButtonElement>(null);
  const deck = useLeadSlidesDeck({
    initialReportId,
    foreignContent,
    foreignContentPending,
    visibilityMode,
    visibilityHydrated,
    deckRef: externalDeckRef ?? internalDeckRef,
  });

  const editorOpen = deck.hasOpenDialog;
  useEffect(() => {
    onEditorOpenChange?.(editorOpen);
    // An unmounted deck has no editor; without this a stale "open" flag would
    // make the host hold a fresh, closed editor.
    return () => onEditorOpenChange?.(false);
  }, [editorOpen, onEditorOpenChange]);

  const staleNotice =
    deck.stale && !hideStaleNotice ? (
      <StaleDataNotice
        updatedAt={deck.stale.updatedAt}
        retrying={deck.stale.isRetrying}
        onRetry={deck.retry}
      />
    ) : null;
  if (deck.placeholder !== null) {
    return deck.isEmpty ? (
      <>
        {staleNotice}
        {deck.placeholder}
      </>
    ) : (
      deck.placeholder
    );
  }

  return (
    <>
      {staleNotice}
      {deck.recordOmissions === undefined ? null : (
        <RecordOmissionNotice summary={deck.recordOmissions} />
      )}
      <LeadSlidesDeckView
        deckRef={externalDeckRef ?? internalDeckRef}
        toggleRef={fullscreenToggleRef ?? toggleButtonRef}
        fullscreen={{ isFullscreen: externalIsFullscreen, onToggle: externalOnToggle }}
        deck={deck}
        selectedKey={selectedKey}
        onSelect={setSelectedKey}
      />
    </>
  );
}
