import "@testing-library/jest-dom/vitest";

import { screen, waitFor, waitForElementToBeRemoved } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => "/head/report",
}));

import { renderWeeklyReportPage } from "../weekly-report-content/weekly-report-page-test-harness";
import {
  AUTHOR_ID_B,
  draftSection,
  submittedSection,
  TWO_PRODUCT_OVERVIEW,
} from "../weekly-report-page/weekly-report-page.section-filter.fixtures";
import { makeWeeklyReportData, PRODUCT_ID_B } from "./weekly-report-page-harness";

const REPORT_SECTIONS = {
  portfolioOverview: TWO_PRODUCT_OVERVIEW,
  leadSections: [submittedSection(), draftSection()],
};

const COPY = {
  en: {
    submitted: "Submitted only",
    all: "Including drafts",
    show: "Show drafts",
    hide: "Hide drafts",
  },
  ru: {
    submitted: "Только отправленные",
    all: "Сейчас с черновиками",
    show: "Показать черновики",
    hide: "Скрыть черновики",
  },
} as const;

function draftPanel(scope: "product" | "lead"): HTMLElement | null {
  return document.getElementById(
    scope === "product" ? `report-product-${PRODUCT_ID_B}-panel` : `report-lead-${AUTHOR_ID_B}`,
  );
}

function expectMode(locale: keyof typeof COPY, all: boolean): HTMLElement {
  const text = COPY[locale];
  const label = screen.getByText(all ? text.all : text.submitted, { exact: true });
  const action = screen.getByRole("button", { name: all ? text.hide : text.show });
  expect(label).toBeVisible();
  expect(label.parentElement).toContainElement(action);
  expect(
    screen.getAllByRole("button", { name: new RegExp(`${text.show}|${text.hide}`, "u") }),
  ).toHaveLength(1);
  expect(screen.queryByRole("menuitem")).not.toBeInTheDocument();
  return action;
}

describe("a live report states which drafts are shown and offers one action", () => {
  afterEach(() => {
    window.sessionStorage.clear();
  });

  it.each([
    ["head", "product", "ru"],
    ["head", "lead", "en"],
    ["viewer", "product", "en"],
    ["viewer", "lead", "ru"],
    ["admin", "product", "en"],
  ] as const)("switches actual records as %s, %s scope, %s", async (role, scope, locale) => {
    const read = vi.fn();
    const user = userEvent.setup();
    renderWeeklyReportPage(makeWeeklyReportData("open", REPORT_SECTIONS), {
      role,
      scope,
      locale,
      onReportRead: read,
    });
    await waitForElementToBeRemoved(() => screen.queryByTestId("weekly-report-skeleton"));
    expect(draftPanel(scope)).toBeNull();
    const show = expectMode(locale, false);
    show.focus();
    await user.keyboard("{Enter}");
    await waitFor(() => {
      expect(draftPanel(scope)).not.toBeNull();
    });
    const hide = expectMode(locale, true);
    expect(hide).toHaveFocus();
    await user.keyboard(" ");
    await waitFor(() => {
      expect(draftPanel(scope)).toBeNull();
    });
    expect(expectMode(locale, false)).toHaveFocus();
    expect(read).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["lead", "open"],
    ["head", "published"],
    ["viewer", "published"],
    ["admin", "archived"],
  ] as const)("does not add a draft choice for %s on a %s report", async (role, status) => {
    renderWeeklyReportPage(
      {
        ...makeWeeklyReportData(status === "archived" ? "published" : status, REPORT_SECTIONS),
        archived: status === "archived",
      },
      { role },
    );
    await waitForElementToBeRemoved(() => screen.queryByTestId("weekly-report-skeleton"));
    expect(
      screen.queryByRole("button", { name: /Show drafts|Hide drafts/u }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /Only submitted sections|All sections/u }),
    ).not.toBeInTheDocument();
  });
});
