import { readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import type { Metadata } from "next";
import { afterEach, describe, expect, it, vi } from "vitest";

const locale = vi.hoisted(() => ({ value: "ru" }));
vi.mock("next-intl/server", () => ({ getLocale: () => Promise.resolve(locale.value) }));
vi.mock("next/font/google", () => ({ Literata: () => ({ variable: "" }) }));

import { ADMIN_TAB_GROUPS } from "../../features/admin";

const APP_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
// The private print page is rendered to a file and never opened in a tab.
const EXEMPT = "print/";

type TitleSource = (props: { searchParams: Promise<{ tab?: string }> }) => Promise<Metadata>;
interface RouteModule {
  readonly generateMetadata?: TitleSource;
}

const pageFiles = readdirSync(APP_DIR, { recursive: true, encoding: "utf8" }).filter(
  (file) => path.basename(file) === "page.tsx" && !file.startsWith(EXEMPT),
);

// A client page takes the title from the layout of its own folder.
async function titleSourceOf(file: string): Promise<TitleSource | undefined> {
  const page = (await import(path.join(APP_DIR, file))) as RouteModule;
  if (page.generateMetadata) return page.generateMetadata;
  const layout = (await import(
    path.join(APP_DIR, path.dirname(file), "layout.tsx")
  )) as RouteModule;
  return layout.generateMetadata;
}

async function titleOf(file: string, tab?: string): Promise<string> {
  const source = await titleSourceOf(file);
  expect(source, `${file} has no title`).toBeDefined();
  const metadata = await source?.({ searchParams: Promise.resolve(tab ? { tab } : {}) });
  const title = metadata?.title;
  if (typeof title !== "string") throw new TypeError(`${file} has no plain title`);
  return title;
}

describe("page titles", () => {
  afterEach(() => {
    locale.value = "ru";
  });

  it.each(["ru", "en"])("gives every route its own title in %s", async (value) => {
    locale.value = value;
    const titles = await Promise.all(pageFiles.map((file) => titleOf(file)));

    expect(pageFiles.length).toBeGreaterThan(10);
    expect(new Set(titles).size, titles.join(" | ")).toBe(titles.length);
  });

  it("names the open Admin section", async () => {
    const tabs = ADMIN_TAB_GROUPS.flatMap((group) => [...group.tabs]);
    const titles = await Promise.all(tabs.map((tab) => titleOf("(app)/admin/page.tsx", tab)));

    expect(new Set(titles).size).toBe(tabs.length);
    expect(titles).toContain("Пользователи\u00A0— Администрирование");
  });

  it("falls back to the default Admin section for an unknown tab", async () => {
    expect(await titleOf("(app)/admin/page.tsx", "nothing")).toBe(
      "Пользователи\u00A0— Администрирование",
    );
  });
});
