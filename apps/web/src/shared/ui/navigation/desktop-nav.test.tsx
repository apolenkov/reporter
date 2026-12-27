// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";

import type { ActiveNavLink } from "./nav-links/nav-links";

vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    className,
    scroll,
  }: {
    readonly href: string;
    readonly children: ReactNode;
    readonly className?: string;
    readonly scroll?: boolean;
  }) => (
    <a href={href} className={className} data-next-scroll={scroll === false ? "false" : "default"}>
      {children}
    </a>
  ),
}));

import { DesktopNav } from "./desktop-nav";

const links: readonly ActiveNavLink[] = [
  { href: "/reports", labelKey: "links.history", roles: ["head"], active: true },
  { href: "/head/report", labelKey: "links.status", roles: ["head"], active: false },
];

describe("DesktopNav route transition contract", () => {
  it("keeps the persistent header in view when a primary link is activated", () => {
    render(<DesktopNav links={links} />);

    const primaryLinks = screen.getAllByRole("link");
    expect(primaryLinks).toHaveLength(2);
    for (const link of primaryLinks) {
      expect(link).toHaveAttribute("data-next-scroll", "false");
    }
  });

  it("keeps text links one row high with an unambiguous active link", () => {
    render(<DesktopNav links={links} />);
    for (const link of screen.getAllByRole("link")) {
      expect(link).toHaveClass("min-h-11");
      expect(link.querySelector("svg")).toBeNull();
    }
    expect(screen.getByRole("link", { name: "History" })).toHaveClass("font-bold");
    expect(screen.getByRole("link", { name: "Status" })).toHaveClass("font-medium");
  });
});
