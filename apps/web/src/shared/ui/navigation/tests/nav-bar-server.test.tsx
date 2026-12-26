import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  usePathname: () => "/head/dashboard",
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("../../../lib/auth/session-provider", () => ({
  useSession: () => ({
    user: { id: "u1", name: "Head User", email: "head@example.test", role: "head" },
    organization: {
      shortName: "Demo",
      fullName: "Example Software Department",
      timeZone: "Europe/Moscow",
    },
    isLoading: false,
    isAuthenticated: true,
  }),
}));

import { NavBar } from "../nav-bar/nav-bar";

describe("NavBar on the server page", () => {
  it("has the reader and the links at once, so the header keeps its height", () => {
    const html = renderToStaticMarkup(
      <QueryClientProvider client={new QueryClient()}>
        <NavBar />
      </QueryClientProvider>,
    );
    expect(html).toContain("Head U.");
    expect(html).toContain('href="/head/dashboard"');
  });
});
