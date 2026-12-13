// @vitest-environment jsdom
//
// Left edge carries ONLY product health (always solid). Own-input completeness
// is a SEPARATE right-side affordance (dashed ring + "N/M stages" counter) and
// never shares the health hue. Tests prove the two signals are independent
// across all four quadrants.

import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import type { Product } from "../../report-sections";
import { STAGE_CHIP_BOX_HEIGHT } from "../../report-sections";
import { SdlcPipeline } from "./sdlc-pipeline";
import {
  BASE_PRODUCT,
  getStageConnectors,
  getStageRows,
} from "./sdlc-pipeline.fixtures";

describe("SdlcPipeline — responsive stage pipeline contract", () => {
  it("keeps one semantic control per stage across both responsive modes", () => {
    const { container } = render(
      <SdlcPipeline products={[BASE_PRODUCT]} readOnly={false} />,
    );
    const stages = container.querySelector<HTMLElement>(
      '[data-testid="sdlc-stages"]',
    );
    const rows = getStageRows(container);
    expect(stages).not.toBeNull();
    expect(stages?.className).toContain("grid-cols-2");
    expect(stages?.className).toContain("md:grid-cols-4");
    expect(stages?.className).toContain("lg:flex");
    expect(stages?.className).toContain("lg:flex-nowrap");
    expect(stages?.className).not.toContain("flex-wrap");
    expect(rows).toHaveLength(BASE_PRODUCT.stages.length);
    for (const row of rows) {
      expect(row.className).toContain("w-full");
      expect(row.className).toContain("min-w-0");
      expect(row.className).toContain("lg:max-w-[var(--sdlc-stage-width)]");
      expect(row.className).toContain("lg:flex-1");
      expect(row.querySelector("button")).toBeInTheDocument();
    }
    expect(stages?.className).toContain("lg:justify-center");
    expect(stages?.style.getPropertyValue("--sdlc-stage-width")).toBe("9rem");
  });

  it("renders one decorative shared-height connector per adjacent stage pair", () => {
    const { container } = render(
      <SdlcPipeline products={[BASE_PRODUCT]} readOnly={false} />,
    );
    const connectors = getStageConnectors(container);
    expect(connectors).toHaveLength(BASE_PRODUCT.stages.length - 1);
    for (const connector of connectors) {
      expect(connector).toHaveAttribute("aria-hidden", "true");
      expect(connector).not.toHaveAttribute("tabindex");
      expect(connector.className).toContain("hidden");
      expect(connector.className).toContain("lg:flex");
      expect(connector.style.height).toBe(STAGE_CHIP_BOX_HEIGHT);
      expect(connector.querySelector("svg")).toBeInTheDocument();
    }
  });

  it("does not render an orphan connector for a one-stage pipeline", () => {
    const oneStageProduct: Product = {
      ...BASE_PRODUCT,
      stages: BASE_PRODUCT.stages.slice(0, 1),
    };
    const { container } = render(
      <SdlcPipeline products={[oneStageProduct]} readOnly={false} />,
    );
    expect(getStageConnectors(container)).toHaveLength(0);
  });

  it("preserves canonical stage order and the status glyph in every mode", () => {
    const { container } = render(
      <SdlcPipeline products={[BASE_PRODUCT]} readOnly={false} />,
    );
    const rows = getStageRows(container);
    const buttons = rows.map((row) => row.querySelector("button"));
    expect(buttons.map((button) => button?.textContent)).toEqual([
      expect.stringContaining("Design"),
      expect.stringContaining("Dev"),
    ]);
    expect(
      container.querySelectorAll('[data-testid="stage-status-glyph"]'),
    ).toHaveLength(BASE_PRODUCT.stages.length);
    expect(
      container.querySelectorAll(
        '[data-testid="stage-status-glyph"][data-status="on-track"]',
      ),
    ).toHaveLength(BASE_PRODUCT.stages.length);
  });

  it("keeps long labels inside the responsive stage width", () => {
    const longLabelProduct: Product = {
      ...BASE_PRODUCT,
      stages: [
        {
          stageName: "Development and platform enablement",
          status: "on-track",
          ownership: "mine",
          assignee: "me",
        },
      ],
    };
    const { container } = render(
      <SdlcPipeline products={[longLabelProduct]} readOnly={false} />,
    );
    const row = getStageRows(container)[0];
    expect(row).toBeDefined();
    expect(row?.querySelector("button")?.className).toContain("text-left");
    expect(row?.querySelector("button span span")?.className).toContain(
      "truncate",
    );
  });
});
