import type { JSX } from "react";
import { describe, expect, it, vi } from "vitest";

vi.mock("../../shared/server/organization/get-org-public", () => ({
  getOrgPublic: vi.fn(),
}));

vi.mock("./login-page.client", () => ({
  LoginPageClient: vi.fn(() => null),
}));

vi.mock("next/font/google", () => ({
  Literata: () => ({ variable: "font-literata" }),
}));

import { getOrgPublic } from "../../shared/server/organization/get-org-public";
import LoginPage from "../page";
import { LoginPageClient } from "./login-page.client";

describe("LoginPage server boundary", () => {
  it("feeds the server-fetched organization into the client first paint", async () => {
    const organization = {
      shortName: "Demo",
      fullName: "Example Software Department",
    };
    vi.mocked(getOrgPublic).mockResolvedValue(organization);

    const { className, children } = (await LoginPage()).props as {
      readonly className: string;
      readonly children: JSX.Element;
    };

    expect(getOrgPublic).toHaveBeenCalledOnce();
    expect(className).toContain("font-literata");
    expect(children.type).toBe(LoginPageClient);
    expect(children.props).toEqual({ initialOrg: organization });
  });
});
