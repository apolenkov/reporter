// @vitest-environment jsdom

import { render as rtlRender, screen } from "@testing-library/react";
import type { ReactElement } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { I18nProvider } from "../../../../i18n/provider";
import { SdlcTooltipProvider } from "../../../../shared/ui/feedback/sdlc-tooltip";
import { RowStatusGlyph, SlideStatusLegend, StageLegend, StageWatermarks } from "./slide-row-marks";

function render(ui: ReactElement) {
  return rtlRender(ui, { wrapper: SdlcTooltipProvider });
}

// A repeated stage (e.g. Testing twice) must not make React warn about
// duplicate keys.
function duplicateKeyWarnings(
  calls: readonly (readonly unknown[])[],
): readonly (readonly unknown[])[] {
  return calls.filter((args) =>
    args.some((arg) => typeof arg === "string" && arg.includes("same key")),
  );
}

describe("slide row stage marks", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("renders repeated stages in the watermarks without duplicate keys", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {
      /* captured for assertions */
    });

    render(<StageWatermarks stageNames={["Testing", "Development", "Testing"]} />);

    expect(duplicateKeyWarnings(error.mock.calls)).toEqual([]);
    expect(screen.getByTestId("slide-stage-watermarks").children).toHaveLength(3);
  });

  it("renders repeated stages in the legend without duplicate keys", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {
      /* captured for assertions */
    });

    render(<StageLegend stageNames={["Testing", "Development", "Testing"]} />);

    expect(duplicateKeyWarnings(error.mock.calls)).toEqual([]);
    expect(screen.getByTestId("slide-stage-legend").children).toHaveLength(3);
  });

  it("renders solid stage marks with a screen-reader stage name", () => {
    render(<StageWatermarks stageNames={["Testing", "Development"]} />);

    const marks = screen.getByTestId("slide-stage-watermarks");
    expect(marks).not.toHaveClass("opacity-[0.28]");
    expect(screen.getByText("Stage: Testing")).toBeInTheDocument();
    expect(screen.getByText("Stage: Development")).toBeInTheDocument();
    const icons = marks.querySelectorAll("svg");
    expect(icons).toHaveLength(2);
    expect(icons[0]).toHaveStyle({ color: "var(--color-stage-testing)" });
    expect(icons[1]).toHaveStyle({ color: "var(--color-stage-development)" });
  });

  it("draws a distinct glyph shape for every row status", () => {
    const tones = [
      "neutral",
      "planned",
      "completed",
      "paused",
      "at-risk",
      "blocked",
      "postponed",
      "note",
    ] as const;
    const shapes = tones.map((tone) => {
      const { container, unmount } = render(<RowStatusGlyph tone={tone} />);
      const markup = container.innerHTML;
      unmount();
      return markup;
    });
    expect(new Set(shapes).size).toBe(tones.length);
    expect(shapes[0]).not.toBe(shapes[2]);
    expect(shapes[0]).not.toBe(shapes[1]);
    expect(shapes[1]).not.toBe(shapes[3]);
  });

  it("lists the statuses present on the slide in the footer legend", () => {
    render(<SlideStatusLegend tones={["paused", "blocked", "completed"]} />);

    const legend = screen.getByTestId("slide-status-legend");
    expect(legend).toHaveTextContent("Paused");
    expect(legend).toHaveTextContent("Blocked");
    expect(legend).toHaveTextContent("Done");
  });

  it("renders Russian stage and status labels", () => {
    render(
      <I18nProvider initialLocale="ru">
        <StageWatermarks stageNames={["Testing"]} />
        <SlideStatusLegend tones={["paused", "completed", "planned"]} />
      </I18nProvider>,
    );

    expect(screen.getByText("Этап: Тестирование")).toBeInTheDocument();
    expect(screen.getByTestId("slide-status-legend")).toHaveTextContent("На паузе");
    expect(screen.getByTestId("slide-status-legend")).toHaveTextContent("Готово");
    expect(screen.getByTestId("slide-status-legend")).toHaveTextContent("Запланировано");
  });
});
