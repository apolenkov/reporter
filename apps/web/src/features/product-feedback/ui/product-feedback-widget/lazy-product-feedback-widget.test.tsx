import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { SessionContext } from "../../../../shared/lib/auth/session-provider";
import { LazyProductFeedbackWidget } from "./lazy-product-feedback-widget";

const session = {
  user: {
    id: "a0000000-0000-4000-8000-000000000001",
    name: "Lead",
    email: "lead@example.test",
    role: "lead" as const,
  },
  organization: null,
  isLoading: false,
  isAuthenticated: true,
};

describe("LazyProductFeedbackWidget", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("loads nothing while product feedback is disabled", () => {
    vi.stubEnv("NEXT_PUBLIC_PRODUCT_FEEDBACK_ENABLED", "false");
    const { container } = render(
      <SessionContext.Provider value={session}>
        <LazyProductFeedbackWidget />
      </SessionContext.Provider>,
    );

    expect(container).toBeEmptyDOMElement();
    expect(screen.queryByTestId("toaster")).not.toBeInTheDocument();
  });

  it("loads nothing for an anonymous reader", () => {
    vi.stubEnv("NEXT_PUBLIC_PRODUCT_FEEDBACK_ENABLED", "true");
    vi.stubEnv("NEXT_PUBLIC_PRODUCT_FEEDBACK_INBOX_ROLES", "admin");
    const { container } = render(
      <SessionContext.Provider
        value={{ user: null, organization: null, isLoading: false, isAuthenticated: false }}
      >
        <LazyProductFeedbackWidget />
      </SessionContext.Provider>,
    );

    expect(container).toBeEmptyDOMElement();
  });
});

it("does not register a widget chunk in production even when enabled", async () => {
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("NEXT_PUBLIC_PRODUCT_FEEDBACK_ENABLED", "true");
  const register = vi.fn(() => () => null);
  vi.resetModules();
  vi.doMock("next/dynamic", () => ({ default: register }));
  try {
    await import("./lazy-product-feedback-widget");
    expect(register).not.toHaveBeenCalled();
  } finally {
    vi.doUnmock("next/dynamic");
    vi.unstubAllEnvs();
    vi.resetModules();
  }
});
