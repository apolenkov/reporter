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

  it("gives the links one row height in both header appearances", () => {
    const wide = render(<DesktopNav links={links} appearance="default" />);
    for (const link of wide.getAllByRole("link")) {
      expect(link).toHaveClass("min-h-11");
    }
    wide.unmount();

    const quiet = render(<DesktopNav links={links} appearance="quiet" />);
    for (const link of quiet.getAllByRole("link")) {
      expect(link).toHaveClass("min-h-11");
    }
    quiet.unmount();
  });
});
