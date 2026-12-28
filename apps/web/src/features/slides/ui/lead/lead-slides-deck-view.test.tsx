// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";

import { fireEvent, render, screen } from "@testing-library/react";
import { createRef, type ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";

import { DocumentBodyPortal } from "../../../../shared/ui/dialogs/document-body-portal";
import { layoutMeetingSlides } from "../../model/product-scope/meeting-slide-layout";
import { meetingProducts } from "../../model/product-scope/meeting-slide-products";
import { buildSectionSlideModel } from "../../model/section-slide-model/section-slide-model";
import type { SlideRowActivateHandler } from "../slide-row-marks/record-edit";
import { foreignContributor, item, makeSection } from "../tests/slide-section.fixtures";
import { LeadSlidesDeckView } from "./lead-slides-deck-view";

const EVERYONE = layoutMeetingSlides(
  meetingProducts(
    buildSectionSlideModel(
      makeSection({
        items: [item({ text: "own row", stableId: "own-stable", priorityRank: 1 })],
      }),
      { foreign: [foreignContributor()] },
    ),
    "product",
    "en",
  ),
);

function renderDeck({
  dialogs = null,
  onRowActivate,
}: {
  readonly dialogs?: ReactNode;
  readonly onRowActivate?: SlideRowActivateHandler;
} = {}) {
  const deckRef = createRef<HTMLDivElement | null>();
  render(
    <LeadSlidesDeckView
      deckRef={deckRef}
      toggleRef={createRef<HTMLButtonElement | null>()}
      fullscreen={{ isFullscreen: true, onToggle: vi.fn() }}
      deck={{ slides: EVERYONE, dialogs, onRowActivate }}
      selectedKey={null}
      onSelect={vi.fn()}
    />,
  );
  return deckRef;
}

const rowOf = (text: RegExp) => {
  const row = screen.getByText(text).closest("li");
  if (row === null) throw new Error("expected a record row");
  return row;
};

const OWN = { kind: "item", stableId: "own-stable" };

describe("LeadSlidesDeckView — editing on the slide", () => {
  it("shows both authors and gives a co-owner row no rank and no control", () => {
    renderDeck({ onRowActivate: vi.fn() });

    expect(rowOf(/own row/)).toHaveTextContent("Priority");
    const foreign = rowOf(/foreign row/);
    expect(foreign).toHaveTextContent("Петров П.П.");
    expect(rowOf(/own row/)).toHaveTextContent("Ильин В.П.");
    expect(foreign).not.toHaveTextContent("Priority");
    expect(screen.getAllByRole("button", { name: /^Edit / })).toHaveLength(1);
  });

  it("opens the own record from its Edit button and by double-click", () => {
    const onRowActivate = vi.fn();
    renderDeck({ onRowActivate });

    fireEvent.click(screen.getByRole("button", { name: "Edit In progress: own row" }));
    fireEvent.doubleClick(screen.getByText(/own row/));

    expect(onRowActivate.mock.calls).toEqual([[OWN], [OWN]]);
  });

  it("leaves a co-owner row inert on double-click", () => {
    const onRowActivate = vi.fn();
    renderDeck({ onRowActivate });

    fireEvent.doubleClick(screen.getByText(/foreign row/));

    expect(onRowActivate).not.toHaveBeenCalled();
  });

  it("carries no control on a deck that cannot be edited", () => {
    renderDeck();

    expect(screen.queryByRole("button", { name: /^Edit / })).not.toBeInTheDocument();
  });
});

describe("LeadSlidesDeckView — dialog portal target", () => {
  it("portals deck dialogs inside the fullscreened deck element", () => {
    const deckRef = renderDeck({
      dialogs: (
        <DocumentBodyPortal>
          <div data-testid="portaled-dialog">dialog</div>
        </DocumentBodyPortal>
      ),
    });

    const dialog = screen.getByTestId("portaled-dialog");
    expect(deckRef.current).not.toBeNull();
    expect(deckRef.current).toContainElement(dialog);
    expect(dialog.parentElement).not.toBe(document.body);
  });

  it("keeps DocumentBodyPortal on document.body without a provider", () => {
    render(
      <DocumentBodyPortal>
        <div data-testid="plain-dialog">dialog</div>
      </DocumentBodyPortal>,
    );
    const dialog = screen.getByTestId("plain-dialog");
    expect(dialog.parentElement).toBe(document.body);
  });
});
