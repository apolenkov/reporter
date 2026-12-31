"use client";

import { type JSX, type ReactNode, type RefObject, useEffect, useState } from "react";

import { PortalTargetProvider } from "../../../../shared/ui/dialogs/document-body-portal";
import type { SlideAddress } from "../../../../shared/ui/report-shell/segmented-toggle/use-report-shell-url-state";
import type { MeetingSlide } from "../../model/product-scope/meeting-slide-layout";
import { MeetingSlideDeck } from "../slide-layout/meeting-slide-deck";
import { RecordEditContext, type SlideRowActivateHandler } from "../slide-row-marks/record-edit";

interface LeadSlidesDeckPresentation {
  readonly slides: readonly MeetingSlide[];
  readonly dialogs: ReactNode;
  readonly onRowActivate?: SlideRowActivateHandler | undefined;
}

// A host that shows the full-screen button itself passes both.
interface LeadDeckFullscreen {
  readonly isFullscreen?: boolean | undefined;
  readonly onToggle?: (() => void) | undefined;
}

interface LeadSlidesDeckViewProps {
  readonly slide?: SlideAddress | undefined;
  readonly deckRef: RefObject<HTMLDivElement | null>;
  readonly toggleRef: RefObject<HTMLButtonElement | null>;
  readonly fullscreen: LeadDeckFullscreen;
  readonly deck: LeadSlidesDeckPresentation;
  readonly selectedKey: string | null;
  readonly onSelect: (key: string) => void;
}

function editableRefOf(slides: readonly MeetingSlide[], recordId: string | undefined) {
  const records = slides.flatMap(({ product }) => [
    ...product.risks,
    ...product.current,
    ...product.next,
    ...product.decisions,
  ]);
  return records.find((record) => record.id === recordId && record.editableRef !== null)
    ?.editableRef;
}

// One listener for every row: a double-click on an own record opens its editor.
function useDoubleClickEdit(
  deckRef: RefObject<HTMLElement | null>,
  { slides, onRowActivate }: LeadSlidesDeckPresentation,
): void {
  useEffect(() => {
    const root = deckRef.current;
    if (root === null || onRowActivate === undefined) return;
    const onDoubleClick = ({ target }: MouseEvent): void => {
      if (!(target instanceof Element)) return;
      const row = target.closest<HTMLElement>("[data-record-id]");
      const ref = row === null ? undefined : editableRefOf(slides, row.dataset.recordId);
      if (ref) onRowActivate(ref);
    };
    root.addEventListener("dblclick", onDoubleClick);
    return () => {
      root.removeEventListener("dblclick", onDoubleClick);
    };
  });
}

export function LeadSlidesDeckView(props: LeadSlidesDeckViewProps): JSX.Element {
  const [portalTarget, setPortalTarget] = useState<HTMLDivElement | null>(null);
  useDoubleClickEdit(props.deckRef, props.deck);

  return (
    <RecordEditContext value={props.deck.onRowActivate}>
      <MeetingSlideDeck
        slide={props.slide}
        lead
        slides={props.deck.slides}
        selectedKey={props.selectedKey}
        onSelect={props.onSelect}
        deckRef={props.deckRef}
        fullscreenToggleRef={props.toggleRef}
        isFullscreen={props.fullscreen.isFullscreen}
        onToggle={props.fullscreen.onToggle}
      >
        {/* Dialogs must portal inside the fullscreened element to stay visible. */}
        <PortalTargetProvider target={portalTarget}>{props.deck.dialogs}</PortalTargetProvider>
        {/* `visible` lets dialogs stay painted when the host hides the deck with
            `invisible` to hold an open editor; it is a no-op otherwise. */}
        <div ref={setPortalTarget} className="visible contents" />
      </MeetingSlideDeck>
    </RecordEditContext>
  );
}
