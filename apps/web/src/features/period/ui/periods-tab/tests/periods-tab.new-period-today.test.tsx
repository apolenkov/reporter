import "@testing-library/jest-dom/vitest";

import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";

import { renderTab } from "../periods-tab.test-harness";

vi.mock("next/navigation", () => ({
  usePathname: () => "/",
  useRouter: () => ({ push: () => undefined, replace: () => undefined }),
  useSearchParams: () => new URLSearchParams(),
}));

afterEach(() => {
  vi.useRealTimers();
});

it("proposes a new period from today's date on the organization clock", async () => {
  // Monday 21 December in UTC, already Tuesday 22 December in Moscow.
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-21T22:30:00.000Z"));
  renderTab({ timeZone: "Europe/Moscow" });

  await userEvent.click(await screen.findByTestId("periods-new-button"));

  expect(screen.getByTestId("periods-create-start")).toHaveValue("2026-12-28");
});
