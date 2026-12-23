// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";

import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { NavIcon } from "./nav-icon";
import { NAV_LINKS } from "./nav-links/nav-links";

describe("NavIcon", () => {
  it("gives every nav link an icon", () => {
    for (const { href, labelKey } of NAV_LINKS) {
      const { container } = render(<NavIcon href={href} />);
      expect(container.querySelector("svg"), labelKey).not.toBeNull();
    }
  });
});
