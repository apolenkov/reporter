// @vitest-environment jsdom

import type { OrganizationPublic } from "@weeklyreport/shared";
import { Children, isValidElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Mock server-side dependencies before importing the component.
// getOrgPublic is a server-only helper; the `server-only` guard is already
// stubbed out by the vitest alias in vitest.config.ts.
vi.mock("../shared/server/organization/get-org-public", () => ({
  getOrgPublic: vi.fn(),
}));
vi.mock("next-intl/server", () => ({
  getLocale: vi.fn(),
}));
vi.mock("next/headers", () => ({
  cookies: vi.fn(),
}));
vi.mock("next/font/google", () => ({
  Onest: () => ({ variable: "font-onest" }),
}));
// Stub client-only components that would fail in a jsdom render of the
// full RSC tree (they are not under test here).
vi.mock("../shared/ui/auth-runtime/error-boundary", () => ({
  QueryErrorBoundary: ({ children }: { readonly children: React.ReactNode }) => children,
}));
vi.mock("../features/telemetry/ui/web-vitals-reporter", () => ({
  WebVitalsReporter: () => null,
}));
vi.mock("../shared/lib/trpc/trpc-provider", () => ({
  TRPCProvider: ({ children }: { readonly children: React.ReactNode }) => children,
}));
// Next.js CSS import — vitest cannot process it, stub it out.
vi.mock("../styles/app.css", () => ({}));

import { cookies } from "next/headers";
import { getLocale } from "next-intl/server";

import { I18nProvider } from "../i18n/provider";
import { SkipToContentLink } from "../i18n/skip-to-content-link";
import { getOrgPublic } from "../shared/server/organization/get-org-public";
import { THEME_COOKIE } from "../theme/config";
import RootLayout, { generateMetadata } from "./layout";

const STUB_ORG: OrganizationPublic = {
  shortName: "TST",
  fullName: "Test Organization",
};

beforeEach(() => {
  vi.mocked(cookies).mockResolvedValue({
    get: () => undefined,
  } as unknown as Awaited<ReturnType<typeof cookies>>);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.mocked(getLocale).mockReset();
  vi.mocked(getOrgPublic).mockReset();
  vi.mocked(cookies).mockReset();
});

async function renderLayout(locale: "en" | "ru" = "en", themeCookie?: string): Promise<Document> {
  vi.mocked(getLocale).mockResolvedValue(locale);
  vi.mocked(cookies).mockResolvedValue({
    get: (name: string) =>
      name === THEME_COOKIE && themeCookie !== undefined ? { name, value: themeCookie } : undefined,
  } as unknown as Awaited<ReturnType<typeof cookies>>);
  const html = renderToStaticMarkup(await RootLayout({ children: null }));
  return new DOMParser().parseFromString(html, "text/html");
}

function containsComponent(node: ReactNode, type: unknown): boolean {
  if (!isValidElement(node)) return false;
  if (node.type === type) return true;
  return Children.toArray((node.props as { readonly children?: ReactNode }).children).some(
    (child) => containsComponent(child, type),
  );
}

function containsInsideProvider(node: ReactNode, ancestor: unknown, child: unknown): boolean {
  if (!isValidElement(node)) return false;
  const children = Children.toArray((node.props as { readonly children?: ReactNode }).children);
  if (node.type === ancestor) {
    return children.some((entry) => containsComponent(entry, child));
  }
  return children.some((entry) => containsInsideProvider(entry, ancestor, child));
}

describe("RootLayout metadata, fonts, and inline-script safety", () => {
  it("uses the required organization name for metadata in the request locale", async () => {
    vi.mocked(getOrgPublic).mockResolvedValue(STUB_ORG);
    vi.mocked(getLocale).mockResolvedValue("en");

    await expect(generateMetadata()).resolves.toEqual({
      title: {
        default: STUB_ORG.fullName,
        template: `%s · ${STUB_ORG.fullName}`,
      },
      description: "Weekly summary reports for a software department.",
    });
  });

  it("uses the Russian description and document language when the locale is Russian", async () => {
    vi.mocked(getOrgPublic).mockResolvedValue(STUB_ORG);
    vi.mocked(getLocale).mockResolvedValue("ru");

    const metadata = await generateMetadata();
    expect(metadata.description).toBe("Еженедельные сводные отчёты программного отдела.");
    const doc = await renderLayout("ru");
    expect(doc.documentElement.getAttribute("lang")).toBe("ru");
    expect(doc.body.textContent).toContain("Перейти к содержимому");
  });

  it("renders the English skip link from the provider dictionary", async () => {
    vi.mocked(getOrgPublic).mockResolvedValue(STUB_ORG);
    vi.mocked(getLocale).mockResolvedValue("en");

    const doc = await renderLayout("en");
    expect(doc.querySelector('a[href="#main-content"]')?.textContent).toBe("Skip to content");
  });

  it("mounts the skip link inside the locale provider", async () => {
    vi.mocked(getOrgPublic).mockResolvedValue(STUB_ORG);
    vi.mocked(getLocale).mockResolvedValue("ru");

    const tree = await RootLayout({ children: null });
    expect(containsInsideProvider(tree, I18nProvider, SkipToContentLink)).toBe(true);
  });

  it("emits no inline __org_data script element", async () => {
    const doc = await renderLayout();
    expect(doc.getElementById("__org_data")).toBeNull();
  });

  it("sets data-theme on the server only for explicit light and dark cookies", async () => {
    const dark = await renderLayout("en", "dark");
    expect(dark.documentElement.dataset.theme).toBe("dark");
    expect(dark.querySelectorAll("script")).toHaveLength(0);
    const light = await renderLayout("en", "light");
    expect(light.documentElement.dataset.theme).toBe("light");
  });

  it("opens light until a reader chooses another theme", async () => {
    for (const value of [undefined, "blue"]) {
      const doc = await renderLayout("en", value);
      expect(doc.documentElement.dataset.theme).toBe("light");
    }
  });

  it("omits data-theme only for the system choice", async () => {
    const doc = await renderLayout("en", "system");
    expect(doc.documentElement.dataset.theme).toBeUndefined();
  });

  it("renders no inline script from layout-owned markup", async () => {
    const doc = await renderLayout();
    expect(doc.querySelector("img")).toBeNull();
    expect(doc.querySelectorAll("script")).toHaveLength(0);
  });

  it("applies only the self-hosted interface font without Google stylesheet links", async () => {
    const doc = await renderLayout();
    expect(doc.documentElement.className.split(" ")).toEqual(["font-onest"]);
    expect(doc.querySelector('link[href*="fonts.googleapis.com"]')).toBeNull();
    expect(doc.querySelector('link[href*="fonts.gstatic.com"]')).toBeNull();
  });

  it("does not render a remote inspection script in the root layout", async () => {
    const doc = await renderLayout();
    expect(doc.querySelector("[data-next-script-src]")).toBeNull();
  });
});
