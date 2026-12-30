// @vitest-environment jsdom

import { fireEvent, render, screen } from "@testing-library/react";
import { sessionRoleSchema } from "@weeklyreport/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { makeQueryState } from "../../test-utils/query-state";

const useQueryMock = vi.fn();
const useSearchParamsMock = vi.fn();

vi.mock("@tanstack/react-query", async () => {
  const actual =
    await vi.importActual<typeof import("@tanstack/react-query")>("@tanstack/react-query");
  return {
    ...actual,
    useQuery: (opts: { queryKey?: readonly unknown[] }) =>
      useQueryMock(opts) as ReturnType<typeof actual.useQuery>,
  };
});

vi.mock("next/navigation", () => ({
  useSearchParams: () => useSearchParamsMock() as URLSearchParams,
}));

vi.mock("../../shared/lib/trpc/trpc-context", async () => {
  const { createMockTRPC } = await vi.importActual<typeof import("../../test-utils/mock-trpc")>(
    "../../test-utils/mock-trpc",
  );
  const { proxy } = createMockTRPC([
    { path: ["auth", "me"], query: null },
    { path: ["org", "getPublic"], query: null },
  ]);
  return { useTRPC: () => proxy };
});

vi.mock("../../features/landing/ui/pulse-background", () => ({
  PulseBackground: () => null,
}));
vi.mock("../../features/landing/ui/pulse-mark", () => ({
  PulseMark: () => null,
}));
vi.mock("../../features/landing/ui/tagline", () => ({
  Tagline: () => null,
}));

const STUB_ORG = {
  shortName: "Demo",
  fullName: "Example Software Department",
};

beforeEach(() => {
  // AUTH_STUB is read at module-eval time — set before importing the module.
  vi.stubEnv("NEXT_PUBLIC_AUTH_STUB", "false");

  useQueryMock.mockImplementation((opts: { queryKey?: readonly unknown[] }) => {
    const path = opts.queryKey?.[0];
    if (Array.isArray(path) && path[0] === "auth" && path[1] === "me") {
      return makeQueryState({ data: null });
    }
    if (Array.isArray(path) && path[0] === "org" && path[1] === "getPublic") {
      return makeQueryState({ data: STUB_ORG });
    }
    return makeQueryState({ data: null });
  });

  useSearchParamsMock.mockReturnValue(new URLSearchParams());
});

afterEach(() => {
  vi.resetModules();
  vi.unstubAllEnvs();
  useQueryMock.mockReset();
  useSearchParamsMock.mockReset();
});

async function loadLoginPageClient() {
  const mod = await import("./login-page.client");
  return mod.LoginPageClient;
}

describe("Primary CTA accessibility", () => {
  it.each([
    ["next=%2Freports%2Freport-1", "/auth/saml/login?next=%2Freports%2Freport-1"],
    ["next=%2Freports%2Freport-1&next=%2Freports%2Freport-2", "/auth/saml/login"],
  ])("uses only a scalar next destination: %s", async (query, href) => {
    useSearchParamsMock.mockReturnValue(new URLSearchParams(query));
    const LoginPageClient = await loadLoginPageClient();
    render(<LoginPageClient initialOrg={STUB_ORG} />);
    expect(screen.getByRole("link", { name: "Sign in" })).toHaveAttribute("href", href);
  });

  it("SVG inside primary CTA link has aria-hidden='true'", async () => {
    const LoginPageClient = await loadLoginPageClient();
    const { container } = render(<LoginPageClient initialOrg={STUB_ORG} />);

    // The SVG is aria-hidden so RTL role queries won't find it; locate via
    // the data-testid anchor then query the SVG from the render container.
    const svgEl = container.querySelector("[data-testid='primary-cta'] svg");
    expect(svgEl).not.toBeNull();
    expect(svgEl).toHaveAttribute("aria-hidden", "true");
  });

  it("uses the concise visible sign-in label as its accessible name", async () => {
    const LoginPageClient = await loadLoginPageClient();
    render(<LoginPageClient initialOrg={STUB_ORG} />);

    const cta = screen.getByRole("link", {
      name: "Sign in",
    });
    expect(cta.parentElement).toHaveClass("wrap-anywhere");
    expect(cta).toHaveAccessibleName("Sign in");
    expect(cta).toHaveTextContent("Sign in");
  });
});

describe("Landing identity", () => {
  it("keeps organization metadata opaque on the desktop green panel", async () => {
    const LoginPageClient = await loadLoginPageClient();
    render(<LoginPageClient initialOrg={STUB_ORG} />);

    expect(screen.getByText("Demo · Example Software Department")).toHaveClass(
      "text-[var(--color-on-dark)]",
    );
  });
});

describe("Sign-in column", () => {
  it("never exposes a local change note or a full revision before sign-in", async () => {
    const revision = "ab12cd34".repeat(5);
    vi.stubEnv("NEXT_PUBLIC_APP_VERSION", revision);
    vi.stubEnv("WR_BUILD_CHANGED", "1");
    const LoginPageClient = await loadLoginPageClient();
    const { container } = render(<LoginPageClient initialOrg={STUB_ORG} />);
    expect(container).toHaveTextContent("vab12cd34");
    expect(container).not.toHaveTextContent(revision);
    expect(container).not.toHaveTextContent("local changes");
  });

  it("does not display arbitrary version strings before sign-in", async () => {
    vi.stubEnv("NEXT_PUBLIC_APP_VERSION", "private-build-path");
    const LoginPageClient = await loadLoginPageClient();
    const { container } = render(<LoginPageClient initialOrg={STUB_ORG} />);
    expect(container).not.toHaveTextContent("private-build-path");
  });

  it("titles the column with a level-two heading below the single h1", async () => {
    const LoginPageClient = await loadLoginPageClient();
    render(<LoginPageClient initialOrg={STUB_ORG} />);

    expect(screen.getByRole("heading", { level: 2 })).toHaveTextContent("Sign in");
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
  });

  it("drops the footer organization name from lg up because the hero names it", async () => {
    const LoginPageClient = await loadLoginPageClient();
    render(<LoginPageClient initialOrg={STUB_ORG} />);

    const footerName = screen.getByText("Example Software Department");
    expect(footerName).toHaveClass("lg:hidden");
    // Without a build version nothing is left to show, so the divider goes too.
    expect(footerName.closest("div")).toHaveClass("lg:hidden");
  });
});

describe("Dev-mode role picker (AUTH_STUB=true, no stored hint)", () => {
  it("shows the direct role picker instead of collapsing the block", async () => {
    vi.stubEnv("NEXT_PUBLIC_AUTH_STUB", "true");
    const LoginPageClient = await loadLoginPageClient();
    render(<LoginPageClient initialOrg={STUB_ORG} />);

    // After the localStorage check resolves (no hint stored in jsdom),
    // the box must offer the role picker and remain available for role choice.
    const picker = await screen.findByTestId("role-picker");
    expect(picker).toBeInTheDocument();
    for (const role of sessionRoleSchema.options) {
      expect(screen.getByTestId(`last-role-option-${role}`)).toBeInTheDocument();
    }
    expect(screen.getByText("Sign in as:")).toBeInTheDocument();
    const roleList = screen.getByRole("list", { name: "Sign in as" });
    expect(roleList).toBeInTheDocument();
    for (const option of roleList.querySelectorAll("a")) {
      expect(option).toHaveClass("min-h-11", "text-sm");
    }
    expect(screen.queryByTestId("last-role-hint-skeleton")).not.toBeInTheDocument();
  });
});

describe("Login page — session query failure", () => {
  it("surfaces the failure instead of rendering the ordinary signed-out state", async () => {
    useQueryMock.mockImplementation((opts: { queryKey?: readonly unknown[] }) => {
      const path = opts.queryKey?.[0];
      if (Array.isArray(path) && path[0] === "auth" && path[1] === "me") {
        return makeQueryState({ data: null, error: new Error("boom") });
      }
      if (Array.isArray(path) && path[0] === "org" && path[1] === "getPublic") {
        return makeQueryState({ data: STUB_ORG });
      }
      return makeQueryState({ data: null });
    });

    const LoginPageClient = await loadLoginPageClient();
    render(<LoginPageClient initialOrg={STUB_ORG} />);

    expect(screen.getByRole("alert").parentElement).toHaveClass("wrap-anywhere");
    expect(screen.getByRole("link", { name: "Sign in" })).toHaveAttribute(
      "href",
      "/auth/saml/login",
    );
    expect(screen.getByRole("button", { name: "Check again" })).toBeInTheDocument();
  });

  it("asks for the session again on request", async () => {
    const refetch = vi.fn();
    useQueryMock.mockImplementation((opts: { queryKey?: readonly unknown[] }) => {
      const path = opts.queryKey?.[0];
      const isSession = Array.isArray(path) && path[0] === "auth";
      if (!isSession) return makeQueryState({ data: STUB_ORG });
      return { ...makeQueryState({ data: null, error: new Error("boom") }), refetch };
    });

    const LoginPageClient = await loadLoginPageClient();
    render(<LoginPageClient initialOrg={STUB_ORG} />);
    fireEvent.click(screen.getByRole("button", { name: "Check again" }));

    expect(refetch).toHaveBeenCalledOnce();
  });

  it("renders Russian sign-in copy when the active locale is ru", async () => {
    vi.stubEnv("NEXT_PUBLIC_AUTH_STUB", "true");
    const [{ I18nProvider }, LoginPageClient] = await Promise.all([
      import("../../i18n/provider"),
      loadLoginPageClient(),
    ]);
    render(
      <I18nProvider initialLocale="ru">
        <LoginPageClient initialOrg={STUB_ORG} />
      </I18nProvider>,
    );

    expect(screen.getByRole("heading", { name: "Вход" })).toBeInTheDocument();
    expect(screen.getByText("Система сводных отчётов")).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Войти в приложение как администратор" }),
    ).toHaveTextContent("Войти в приложение");
    expect(await screen.findByText("Войти как:")).toBeInTheDocument();
    expect(screen.getByTestId("last-role-switcher")).toHaveClass("sm:grid-cols-2");
    expect(screen.getByRole("link", { name: "Лид" })).toBeInTheDocument();
  });
});

describe("The way back to the requested page", () => {
  const replaceSpy = vi.fn();

  function signedInAs(role: string | null) {
    useQueryMock.mockImplementation((opts: { queryKey?: readonly unknown[] }) => {
      const path = opts.queryKey?.[0];
      const isSession = Array.isArray(path) && path[0] === "auth";
      return makeQueryState({ data: isSession ? role && { role } : STUB_ORG });
    });
  }

  beforeEach(() => {
    vi.stubGlobal("location", { href: "http://localhost/", replace: replaceSpy });
  });

  afterEach(() => {
    replaceSpy.mockReset();
    window.sessionStorage.clear();
    window.localStorage.clear();
    vi.unstubAllGlobals();
  });

  async function renderLogin(query = "") {
    useSearchParamsMock.mockReturnValue(new URLSearchParams(query));
    const LoginPageClient = await loadLoginPageClient();
    return render(<LoginPageClient initialOrg={STUB_ORG} />);
  }

  it.each([
    ["next=%2Freports%2Fone&reason=session-ended", /Your session has ended/],
    ["next=%2Freports%2Fone", /we will open the page you asked for/],
    ["next=%2Freports%2Fone&reason=expired", /we will open the page you asked for/],
  ])("says why sign-in is shown: %s", async (query, text) => {
    await renderLogin(query);
    expect(screen.getByRole("status")).toHaveTextContent(text);
  });

  it("says the session ended when no refused request could say it", async () => {
    window.localStorage.setItem("weeklyreport:signedIn", "1");
    await renderLogin("next=%2Freports%2Fone");
    expect(screen.getByRole("status")).toHaveTextContent(/Your session has ended/);
  });

  it("leads the developer sign-in back to the asked tab", async () => {
    vi.stubEnv("NEXT_PUBLIC_AUTH_STUB", "true");
    await renderLogin("next=%2Fhead%2Fdashboard%3Ftab%3Drisks");
    expect(screen.getByTestId("primary-cta").getAttribute("href")).toContain(
      "redirect=%2Fhead%2Fdashboard%3Ftab%3Drisks",
    );
  });

  it("says nothing extra on a plain visit", async () => {
    await renderLogin();
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("opens the page remembered before the identity provider, once", async () => {
    signedInAs(null);
    const { unmount } = await renderLogin("next=%2Freports%2Fone%3Fmode%3Dslides");
    const signIn = screen.getByRole("link", { name: "Sign in" });
    // The next render simulates the return from SSO. JSDOM cannot navigate there.
    signIn.addEventListener(
      "click",
      (event) => {
        event.preventDefault();
      },
      { once: true },
    );
    fireEvent.click(signIn);
    unmount();

    signedInAs("head");
    const second = await renderLogin();
    expect(replaceSpy).toHaveBeenLastCalledWith("/reports/one?mode=slides");
    second.unmount();

    await renderLogin();
    expect(replaceSpy).toHaveBeenLastCalledWith("/head/dashboard");
  });

  it("stays on the sign-in page with a live session when the address asks for it", async () => {
    signedInAs("head");
    await renderLogin("stay=1");
    expect(replaceSpy).not.toHaveBeenCalled();
  });

  it("opens the home page when the remembered address points outside", async () => {
    window.sessionStorage.setItem("weeklyreport:returnTo", "//evil.example/reports");
    signedInAs("head");
    await renderLogin();
    expect(replaceSpy).toHaveBeenLastCalledWith("/head/dashboard");
  });
});
