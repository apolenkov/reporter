import { fireEvent, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { renderTab } from "../activities-table/activities-tab.fixtures";

const navigation = vi.hoisted(() => ({
  search: "",
  replace: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  usePathname: () => "/admin",
  useRouter: () => ({ replace: navigation.replace }),
  useSearchParams: () => new URLSearchParams(navigation.search),
}));

describe("ActivitiesTab — search address", () => {
  beforeEach(() => {
    navigation.search = "";
    navigation.replace.mockReset();
  });

  it("restores and writes the search query in the page address", async () => {
    navigation.search = "tab=activities&activitiesSearch=Onboarding";
    renderTab();

    await screen.findByText("Onboarding Revamp");
    const search = screen.getByDisplayValue("Onboarding");

    fireEvent.change(search, { target: { value: "Revamp" } });

    const url = String(navigation.replace.mock.calls.at(-1)?.[0]);
    expect(new URLSearchParams(url.slice("/admin?".length)).get("activitiesSearch")).toBe("Revamp");
  });
});
