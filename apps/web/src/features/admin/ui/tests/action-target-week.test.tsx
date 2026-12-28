// @vitest-environment jsdom
import { renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import { expect, it } from "vitest";

import { I18nProvider } from "../../../../i18n/provider";
import { useActionTarget } from "../jobs/use-action-target";
import { event } from "./action-log-tab.fixtures";

it.each([
  ["ru", "Неделя 51, 14–20 дек. 2026"],
  ["en", "Week 51, Dec 14–20, 2026"],
] as const)("localizes the stored default report week and dates in %s", (locale, label) => {
  const periods = [
    {
      id: "published-target",
      weekLabel: "Week 51",
      periodStart: new Date("2026-12-14"),
      periodEnd: new Date("2026-12-20"),
    },
  ];
  const { result } = renderHook(() => useActionTarget(undefined, periods), {
    wrapper: ({ children }: { readonly children: ReactNode }) => (
      <I18nProvider initialLocale={locale}>{children}</I18nProvider>
    ),
  });
  expect(result.current(event("published", "actor", { procedure: "period.publish" }))).toBe(label);
});

it.each(["reports.saveDraft", "reports.submit"])(
  "does not treat the section of %s as a report",
  (procedure) => {
    const { result } = renderHook(() => useActionTarget(undefined, []));
    expect(result.current(event("section", "actor", { procedure }))).toBeUndefined();
  },
);
