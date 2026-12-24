import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { Role, WeeklyReportGetResponse } from "@weeklyreport/shared";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { makeTRPCProxy } from "../../../shared/lib/trpc/trpc";
import { TRPCProxyContext } from "../../../shared/lib/trpc/trpc-context";
import { MobileNav } from "../../../shared/ui/navigation/mobile-nav";
import { KeyboardCommandsProvider } from "./keyboard-commands-provider";
import { QuickJumpNavEntry } from "./quick-jump-nav-entry";

const navigation = vi.hoisted(() => ({
  pathname: "/reports",
  searchParams: new URLSearchParams(),
  push: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  usePathname: () => navigation.pathname,
  useSearchParams: () => navigation.searchParams,
  useRouter: () => ({ push: navigation.push }),
}));

const session = vi.hoisted(() => ({
  state: {
    user: { id: "u1", name: "Lead", email: "lead@test.local", role: "lead" },
    organization: null,
    isLoading: false,
    isAuthenticated: true,
  },
}));

vi.mock("../../../shared/lib/auth/session-provider", () => ({
  useSession: () => session.state,
}));

const REPORT_ID = "a0000000-0000-4000-8000-000000000001";

function Harness({
  children,
  seed,
}: {
  readonly children?: ReactNode;
  readonly seed?: (client: QueryClient, trpc: ReturnType<typeof makeTRPCProxy>) => void;
}) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const trpc = makeTRPCProxy(client);
  client.setQueryData(trpc.reports.myHistory.queryKey({ limit: 50 }), {
    items: [
      {
        sectionId: "s1",
        reportId: REPORT_ID,
        periodStart: new Date("2026-10-12T00:00:00.000Z"),
        periodEnd: new Date("2026-10-18T00:00:00.000Z"),
        deadline: null,
        reportStatus: "draft",
        sectionStatus: "draft",
        submittedAt: null,
        publishedAt: null,
      },
    ],
    nextCursor: null,
    organizationTimeZone: "UTC",
  });
  // The header reads the lead's section on every screen.
  client.setQueryData(trpc.reports.getActive.queryKey(), null);
  seed?.(client, trpc);
  return (
    <QueryClientProvider client={client}>
      <TRPCProxyContext.Provider value={trpc}>
        <KeyboardCommandsProvider>{children}</KeyboardCommandsProvider>
      </TRPCProxyContext.Provider>
    </QueryClientProvider>
  );
}

const menuIdentity = {
  role: "lead",
  initials: "UU",
  userName: "User",
  department: "",
} as const;

function seedReport(client: QueryClient, trpc: ReturnType<typeof makeTRPCProxy>): void {
  client.setQueryData(trpc.reports.compiledHistory.queryKey({ includeArchive: false }), {
    entries: [],
  } as never);
  client.setQueryData(trpc.weeklyReport.get.queryKey({ reportId: REPORT_ID }), {
    status: "active",
    reportId: REPORT_ID,
    portfolioOverview: [
      {
        productId: "p1",
        productName: "Atlas",
        worstStatus: "green",
        stageCount: 1,
        leadIds: ["l1"],
        leadNames: ["Alex"],
      },
    ],
    leadSections: [{ authorId: "l1", authorName: "Alex", projects: [], items: [], risks: [] }],
  } as unknown as WeeklyReportGetResponse);
}

function setScreen(pathname: string, role: Role) {
  navigation.pathname = pathname;
  navigation.searchParams = new URLSearchParams();
  session.state = {
    ...session.state,
    user: { id: "u1", name: "User", email: "user@test.local", role },
  };
}

describe("KeyboardCommandsProvider", () => {
  beforeEach(() => {
    navigation.pathname = "/reports";
    navigation.searchParams = new URLSearchParams();
    navigation.push.mockClear();
    session.state = {
      user: { id: "u1", name: "Lead", email: "lead@test.local", role: "lead" },
      organization: null,
      isLoading: false,
      isAuthenticated: true,
    };
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("opens quick jump with Ctrl+K, navigates with Enter and restores focus on Escape", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const user = userEvent.setup();
    render(
      <Harness>
        <button type="button">Opener</button>
      </Harness>,
    );
    const opener = screen.getByRole("button", { name: "Opener" });
    opener.focus();
    await user.keyboard("{Control>}k{/Control}");
    const dialog = await screen.findByRole("dialog");
    const combobox = within(dialog).getByRole("combobox");
    expect(combobox).toHaveFocus();
    expect(within(dialog).getByRole("listbox")).toBeInTheDocument();
    expect(within(dialog).getByRole("option", { name: "Report" })).toBeInTheDocument();
    expect(within(dialog).getByRole("option", { name: /Week 42/ })).toBeInTheDocument();
    await user.keyboard("{Escape}");
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull();
    });
    expect(opener).toHaveFocus();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("navigates the week option chosen with arrow keys", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.keyboard("{Control>}k{/Control}");
    const dialog = await screen.findByRole("dialog");
    const combobox = within(dialog).getByRole("combobox");
    await user.keyboard("Week");
    expect(combobox).toHaveAttribute(
      "aria-activedescendant",
      screen.getByRole("option", { name: /Week 42/ }).id,
    );
    await user.keyboard("{Enter}");
    expect(navigation.push).toHaveBeenCalledWith(`/reporter/report/${REPORT_ID}`);
  });

  it("does not open while another modal dialog is open", async () => {
    const user = userEvent.setup();
    render(
      <Harness>
        <div role="dialog" aria-modal="true" aria-label="Other">
          Other dialog
        </div>
      </Harness>,
    );
    await user.keyboard("{Control>}k{/Control}");
    expect(screen.queryByRole("combobox")).toBeNull();
  });

  it("opens from the visible header entry with its key label", async () => {
    const user = userEvent.setup();
    render(
      <Harness>
        <QuickJumpNavEntry variant="menu" />
      </Harness>,
    );
    const entry = screen.getByRole("button", { name: /Quick jump/ });
    expect(entry).toHaveTextContent("Ctrl+K");
    await user.click(entry);
    expect(await screen.findByRole("dialog")).toBeInTheDocument();
    expect(screen.getByRole("combobox")).toBeInTheDocument();
  });

  it("opens from the phone menu with focus in the search and returns it to the menu", async () => {
    const user = userEvent.setup();
    render(
      <Harness>
        <MobileNav {...menuIdentity} links={[]} />
      </Harness>,
    );
    await user.click(screen.getByRole("button", { name: "Open navigation menu" }));
    await user.click(await screen.findByRole("button", { name: /Quick jump/ }));
    await waitFor(() => {
      expect(screen.getByRole("combobox")).toHaveFocus();
    });
    expect(screen.getAllByRole("dialog")).toHaveLength(1);
    await user.keyboard("{Escape}");
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull();
    });
    expect(screen.getByRole("button", { name: "Open navigation menu" })).toHaveFocus();
  });

  it("shows the rail hint with its keys without a native title and opens the palette", async () => {
    const user = userEvent.setup();
    render(
      <Harness>
        <QuickJumpNavEntry variant="rail" />
      </Harness>,
    );
    const entry = screen.getByRole("button", { name: /Quick jump/ });
    expect(entry).not.toHaveAttribute("title");
    await user.tab();
    expect(entry).toHaveFocus();
    expect(await screen.findByRole("tooltip")).toHaveTextContent(/Quick jump.*Ctrl\+K/);
    await user.keyboard("{Enter}");
    expect(await screen.findByRole("dialog")).toBeInTheDocument();
    expect(screen.getByRole("combobox")).toHaveFocus();
  });

  it("lists only shortcuts active on the screen and ignores ? in text fields", async () => {
    setScreen(`/reporter/report/${REPORT_ID}`, "lead");
    const user = userEvent.setup();
    render(
      <Harness>
        <input aria-label="Field" />
      </Harness>,
    );
    const field = screen.getByLabelText("Field");
    await user.click(field);
    await user.keyboard("?");
    expect(field).toHaveValue("?");
    expect(screen.queryByRole("dialog")).toBeNull();
    field.blur();
    await user.keyboard("{Shift>}?{/Shift}");
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText("Save and add another")).toBeInTheDocument();
    expect(within(dialog).getByText("Move record to next week")).toBeInTheDocument();
    expect(within(dialog).getByText("Ctrl+Enter")).toBeInTheDocument();
    expect(within(dialog).getByText("Alt+←")).toBeInTheDocument();
    expect(within(dialog).queryByText("Next slide")).toBeNull();
  });

  it("offers products and leads already loaded on the report screen without a request", async () => {
    setScreen(`/head/report/${REPORT_ID}`, "head");
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const user = userEvent.setup();
    render(<Harness seed={seedReport} />);
    await user.keyboard("{Control>}k{/Control}");
    const dialog = await screen.findByRole("dialog");
    const product = within(dialog).getByRole("option", { name: "Atlas" });
    expect(within(dialog).getByRole("option", { name: "Alex" })).toBeInTheDocument();
    expect(within(dialog).queryByRole("option", { name: /next week/ })).toBeNull();
    await user.click(product);
    expect(navigation.push).toHaveBeenCalledWith(
      `/head/report/${REPORT_ID}?scope=product#report-product-p1`,
    );
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("moves focus to a product that appears only after the view switches", async () => {
    setScreen(`/head/report/${REPORT_ID}`, "head");
    const user = userEvent.setup();
    const view = render(<Harness seed={seedReport} />);
    await user.keyboard("{Control>}k{/Control}");
    await user.click(await screen.findByRole("option", { name: "Atlas" }));
    expect(navigation.push).toHaveBeenCalledOnce();
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull();
    });
    view.rerender(
      <Harness seed={seedReport}>
        <div id="report-product-p1">
          <button id="report-product-p1-toggle" type="button">
            Atlas details
          </button>
        </div>
      </Harness>,
    );
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Atlas details" })).toHaveFocus();
    });
  });

  it("focuses a lead's own product in place and offers no lead to jump to", async () => {
    setScreen(`/reporter/report/${REPORT_ID}`, "lead");
    const user = userEvent.setup();
    render(
      <Harness
        seed={(client, trpc) => {
          client.setQueryData(trpc.leadForm.statusOverview.queryKey({ reportId: REPORT_ID }), {
            current: {
              section: {
                reportId: REPORT_ID,
                authorId: "l1",
                authorName: "Alex",
                projects: [{ projectId: "p1", projectName: "Atlas" }],
              },
            },
          } as never);
        }}
      >
        <article id="product:p1" tabIndex={-1} aria-label="Atlas" />
      </Harness>,
    );
    await user.keyboard("{Control>}k{/Control}");
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).queryByText("Reporters")).toBeNull();
    await user.keyboard("atlas{Enter}");
    await waitFor(() => {
      expect(screen.getByRole("article", { name: "Atlas" })).toHaveFocus();
    });
    expect(navigation.push).not.toHaveBeenCalled();
  });

  it("keeps the option chosen with arrows in view and announces an empty search", async () => {
    const scrolled = vi.spyOn(Element.prototype, "scrollIntoView");
    const user = userEvent.setup();
    render(<Harness />);
    await user.keyboard("{Control>}k{/Control}");
    const combobox = await screen.findByRole("combobox");
    await user.keyboard("{ArrowDown}");
    expect(scrolled.mock.instances.at(-1)).toHaveAttribute(
      "id",
      combobox.getAttribute("aria-activedescendant"),
    );
    await user.keyboard("no such page");
    expect(screen.getByRole("status")).toHaveTextContent("Nothing found");
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(combobox).toHaveAttribute("aria-expanded", "false");
  });

  it("shows different pages for another role and no lead-only shortcuts", async () => {
    setScreen("/head/dashboard", "head");
    const user = userEvent.setup();
    render(<Harness />);
    await user.keyboard("{Control>}k{/Control}");
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByRole("option", { name: "Dashboard" })).toBeInTheDocument();
    expect(within(dialog).queryByRole("option", { name: "Report" })).toBeNull();
    await user.keyboard("{Escape}");
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull();
    });
    await user.keyboard("?");
    const help = await screen.findByRole("dialog");
    expect(within(help).getByText("Quick jump")).toBeInTheDocument();
    expect(within(help).queryByText("Move record to next week")).toBeNull();
  });
});
