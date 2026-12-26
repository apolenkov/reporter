// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";

import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { SdlcTooltipProvider } from "../../../../shared/ui/feedback/sdlc-tooltip";
import type { RiskEntry } from "../../../report-sections";
import { RiskCard } from "../review-acknowledge-bar/risk-card";

const blockedRisk: RiskEntry = {
  id: "risk-1",
  productId: "p1",
  productName: "Платёжный шлюз",
  severity: "blocked",
  stageNames: ["Dev"],
  text: "Риск конвейера",
  impact: "Простой безопасности",
  mitigation: "Резерв шлюза",
};

function renderCard(): void {
  render(
    <SdlcTooltipProvider>
      <RiskCard
        risk={blockedRisk}
        readOnly={false}
        onEdit={() => undefined}
        onDelete={() => undefined}
      />
    </SdlcTooltipProvider>,
  );
}

describe("RiskCard — names and words on a narrow card", () => {
  it("moves words of the product name, the risk text and its details whole", () => {
    renderCard();

    for (const phrase of ["Платёжный шлюз", "Риск конвейера", "Простой безопасности"]) {
      const text = screen.getByText(phrase);
      expect(text).toBeVisible();
      expect(text).toHaveClass("break-words");
      expect(text).not.toHaveClass("hyphens-auto");
      expect(text).not.toHaveClass("truncate", "text-ellipsis");
    }
  });
});
