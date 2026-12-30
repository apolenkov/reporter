// @vitest-environment jsdom

import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import type { AppLocale } from "../../../../i18n/config";
import { I18nProvider } from "../../../../i18n/provider";
import { createTranslatorFor } from "../../../../i18n/translate";
import { statusLabel } from "../../../../shared/lib/status/status-presentation";
import { makeReportSectionFixture } from "../../../../test-utils/report-section-fixtures";
import { projectStatusOverview } from "../../model/status-overview-next-step/status-overview";
import { CURRENT_PRODUCT } from "../../model/status-overview-next-step/status-overview.fixtures";
import { OverviewUnitSavedRecordsList } from "./overview-unit-records";

// The Overview projects records in the projection language and renders them
// after the reader may have switched the page to the other one.
function blockedRiskUnit(projected: AppLocale) {
  const currentSection = makeReportSectionFixture({
    projects: [{ projectId: CURRENT_PRODUCT, projectName: "Billing", trafficLight: "green" }],
    risks: [
      {
        id: "10000000-0000-4000-8000-000000000050",
        stableId: "10000000-0000-4000-8000-000000000051",
        projectId: CURRENT_PRODUCT,
        risk: "Vendor delay",
        impact: "Release delay",
        mitigation: "Escalate",
        severity: "blocked",
        stageNames: [],
      },
    ],
  });
  const model = projectStatusOverview(
    {
      current: {
        reportId: currentSection.reportId,
        periodStart: new Date("2026-08-31T00:00:00.000Z"),
        periodEnd: new Date("2026-09-06T00:00:00.000Z"),
        section: currentSection,
      },
      predecessor: { availability: "unavailable", reason: "no_predecessor" },
    },
    { locale: projected },
  );
  const unit = model.units.find((entry) => entry.kind === "product");
  if (unit === undefined) throw new Error("the projected model lost the product unit");
  return unit;
}

const LANGUAGE_PAIRS: readonly { readonly projected: AppLocale; readonly shown: AppLocale }[] = [
  { projected: "en", shown: "en" },
  { projected: "en", shown: "ru" },
  { projected: "ru", shown: "en" },
  { projected: "ru", shown: "ru" },
];

describe("record severity badge across languages", () => {
  it.each(LANGUAGE_PAIRS)(
    "picks icon and color from the severity code when projected in $projected and shown in $shown",
    ({ projected, shown }) => {
      const unit = blockedRiskUnit(projected);
      expect(unit.records?.[0]?.severity).toBe("blocked");
      render(
        <I18nProvider initialLocale={shown}>
          <OverviewUnitSavedRecordsList unit={unit} />
        </I18nProvider>,
      );
      const row = screen.getByText("Vendor delay").closest("li");
      expect(row?.querySelector(".lucide-octagon-alert")).not.toBeNull();
      expect(row?.querySelector(".lucide-circle-alert")).toBeNull();
      expect(row?.querySelector("span[class*='--color-destructive']")).not.toBeNull();
      const t = createTranslatorFor(shown, "leadOverview");
      expect(
        screen.getByText(t("sv.rs", { severity: statusLabel("blocked", "screen", shown) })),
      ).toBeInTheDocument();
    },
  );
});
