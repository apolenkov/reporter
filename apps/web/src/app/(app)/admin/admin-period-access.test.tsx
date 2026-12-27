// @vitest-environment jsdom

import { render, screen } from "@testing-library/react";
import type { Role, UserSession } from "@weeklyreport/shared";
import { type ComponentProps, isValidElement, type ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";

import { resolveServerSession } from "../../../shared/server/auth/get-server-session";
import { RoleGate } from "../../../shared/ui/auth-runtime/role-gate";

vi.mock("../../../shared/server/auth/get-server-session", () => ({
  resolveServerSession: vi.fn(),
}));

import HeadLayout from "../head/layout";
import AdminLayout from "./layout";

function syntheticSession(role: Role): UserSession {
  return {
    userId: "a0000000-0000-4000-8000-000000000021",
    email: "synthetic@example.test",
    name: "Synthetic",
    role,
    activeReportId: null,
    activeReportSectionId: null,
  };
}

type Layout = (props: { readonly children: ReactNode }) => ReactNode;

// Resolve the actual layout's server gate before giving its result to jsdom.
async function renderLayout(layout: Layout, role: Role) {
  vi.mocked(resolveServerSession).mockResolvedValue({
    status: "authenticated",
    session: syntheticSession(role),
  });
  const gate = layout({ children: <span data-testid="period-route-content">Period</span> });
  if (!isValidElement<ComponentProps<typeof RoleGate>>(gate) || gate.type !== RoleGate) {
    throw new Error("The route must keep its existing RoleGate");
  }
  render(await RoleGate(gate.props));
}

describe("Admin Periods and the existing report destination", () => {
  it("allows an administrator to open the Admin Periods content", async () => {
    await renderLayout(AdminLayout, "admin");
    expect(screen.getByTestId("period-route-content")).toBeInTheDocument();
  });

  it.each(["lead", "head", "viewer"] as const)(
    "does not grant %s access to Admin Periods",
    async (role) => {
      await renderLayout(AdminLayout, role);
      expect(screen.queryByTestId("period-route-content")).toBeNull();
      expect(screen.getByText(/page unavailable/i)).toBeInTheDocument();
    },
  );

  it.each(["admin", "head"] as const)(
    "keeps existing %s access to the Head report route",
    async (role) => {
      await renderLayout(HeadLayout, role);
      expect(screen.getByTestId("period-route-content")).toBeInTheDocument();
    },
  );

  it.each(["lead", "viewer"] as const)("does not widen Head report access to %s", async (role) => {
    await renderLayout(HeadLayout, role);
    expect(screen.queryByTestId("period-route-content")).toBeNull();
    expect(screen.getByText(/page unavailable/i)).toBeInTheDocument();
  });
});
