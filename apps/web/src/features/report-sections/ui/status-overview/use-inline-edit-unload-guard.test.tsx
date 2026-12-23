import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  OverviewInputProvider,
  useRetainedOverviewState,
} from "../../../../features/report-pages/ui/lead/shell/overview-input-provider/overview-input-provider";
import type { OverviewPlanState } from "../../../../features/report-pages/ui/lead/shell/overview-placement-confirmation/overview-plan-command";
import { SessionContext } from "../../../../shared/lib/auth/session-provider";
import { useBeforeUnloadGuard } from "../../model/autosave/autosave-effects";
import { useInlineEditUnloadGuard } from "./use-inline-edit-unload-guard";

const routerPush = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: routerPush,
    replace: vi.fn(),
    back: vi.fn(),
    forward: vi.fn(),
    refresh: vi.fn(),
    prefetch: vi.fn(),
  }),
}));

const session = {
  user: {
    id: "lead-1",
    name: "Test Lead",
    email: "lead@example.com",
    role: "lead" as const,
  },
  organization: null,
  isLoading: false,
  isAuthenticated: true,
};

function Guard({
  enabled = true,
  keptInApp,
}: {
  readonly enabled?: boolean;
  readonly keptInApp?: boolean;
}) {
  return <>{useInlineEditUnloadGuard(enabled, { keptInApp })}</>;
}

function DirtyAutosave() {
  useBeforeUnloadGuard(true);
  return null;
}

function WithProviders({ children }: { readonly children: React.ReactNode }) {
  return (
    <SessionContext.Provider value={session}>
      <OverviewInputProvider>{children}</OverviewInputProvider>
    </SessionContext.Provider>
  );
}

function RetainedPlan() {
  const [value, setValue] = useRetainedOverviewState("plan", "report-a");
  return (
    <div>
      <span>{value?.fields.reason ?? "No retained input"}</span>
      <button
        onClick={() => {
          setValue({
            fields: { reason: "Retained reason" },
            baseline: { reason: "" },
          } as OverviewPlanState);
        }}
      >
        Type
      </button>
    </div>
  );
}

function appendLink(
  href: string,
  options: { readonly download?: boolean; readonly target?: string } = {},
) {
  const link = document.createElement("a");
  link.href = href;
  if (options.download === true) link.setAttribute("download", "");
  if (options.target !== undefined) link.target = options.target;

  const onNavigate = vi.fn();
  link.addEventListener("click", (event) => {
    onNavigate(event.defaultPrevented);
    event.preventDefault();
  });
  document.body.append(link);
  return { link, onNavigate };
}

const realLocationDescriptor = Object.getOwnPropertyDescriptor(window, "location");

function stubLocation(assign: ReturnType<typeof vi.fn>) {
  Object.defineProperty(window, "location", {
    value: {
      href: "http://localhost:3000/reporter/report",
      origin: "http://localhost:3000",
      assign,
    },
    configurable: true,
  });
}

function pendingUnloadEvent() {
  return new Event("beforeunload", { cancelable: true });
}

afterEach(() => {
  cleanup();
  document.querySelectorAll("body > a").forEach((link) => {
    link.remove();
  });
  if (realLocationDescriptor) {
    Object.defineProperty(window, "location", realLocationDescriptor);
  }
});

describe("useInlineEditUnloadGuard", () => {
  it("opens the shared confirmation with the consequences instead of window.confirm", async () => {
    const confirm = vi.spyOn(window, "confirm");
    const { link, onNavigate } = appendLink("/reports");
    render(<Guard />);

    const notCanceled = fireEvent.click(link);

    expect(notCanceled).toBe(false);
    expect(confirm).not.toHaveBeenCalled();
    expect(onNavigate).not.toHaveBeenCalled();
    const dialog = await screen.findByRole("alertdialog", { name: "Leave without saving?" });
    expect(
      within(dialog).getByText(
        "The open editor has unsaved changes. They will be lost if you leave this page.",
      ),
    ).toBeVisible();
    expect(within(dialog).getByRole("button", { name: "Stay" })).toBeVisible();
    expect(within(dialog).getByRole("button", { name: "Leave without saving" })).toBeVisible();
  });

  it("keeps the page and the typed input when Stay is chosen", async () => {
    const { link, onNavigate } = appendLink("/reports");
    render(<Guard />);
    fireEvent.click(link);
    const dialog = await screen.findByRole("alertdialog", { name: "Leave without saving?" });

    await userEvent.click(within(dialog).getByRole("button", { name: "Stay" }));

    await waitFor(() => {
      expect(screen.queryByRole("alertdialog")).toBeNull();
    });
    expect(onNavigate).not.toHaveBeenCalled();
    expect(routerPush).not.toHaveBeenCalled();
  });

  it("pushes an app link without reloading the page", async () => {
    const assign = vi.fn();
    stubLocation(assign);
    const { link } = appendLink("/reports");
    render(<Guard />);
    fireEvent.click(link);
    const dialog = await screen.findByRole("alertdialog", { name: "Leave without saving?" });

    await userEvent.click(within(dialog).getByRole("button", { name: "Leave without saving" }));

    expect(routerPush).toHaveBeenCalledWith("/reports");
    expect(assign).not.toHaveBeenCalled();
    await waitFor(() => {
      expect(screen.queryByRole("alertdialog")).toBeNull();
    });
  });

  it("assigns an external link after confirmation", async () => {
    const assign = vi.fn();
    stubLocation(assign);
    const { link } = appendLink("https://example.com/report");
    render(<Guard />);
    fireEvent.click(link);
    const dialog = await screen.findByRole("alertdialog", { name: "Leave without saving?" });

    await userEvent.click(within(dialog).getByRole("button", { name: "Leave without saving" }));

    expect(assign).toHaveBeenCalledWith("https://example.com/report");
    expect(routerPush).not.toHaveBeenCalled();
  });

  it("lets an app link through without asking when the input is kept inside the app", async () => {
    const { link, onNavigate } = appendLink("/reports");
    render(
      <WithProviders>
        <RetainedPlan />
        <Guard keptInApp />
      </WithProviders>,
    );
    await userEvent.click(screen.getByRole("button", { name: "Type" }));

    fireEvent.click(link);

    expect(onNavigate).toHaveBeenCalledWith(false);
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(screen.getByText("Retained reason")).toBeVisible();
  });

  it("still warns before kept input is lost by leaving the app", async () => {
    const { link, onNavigate } = appendLink("https://example.com/report");
    render(<Guard keptInApp />);
    const unload = pendingUnloadEvent();
    window.dispatchEvent(unload);

    fireEvent.click(link);

    expect(unload.defaultPrevented).toBe(true);
    expect(onNavigate).not.toHaveBeenCalled();
    expect(await screen.findByRole("alertdialog", { name: "Leave without saving?" })).toBeVisible();
  });

  it("does not interfere with modified, new-tab, download or middle-button clicks", () => {
    const confirm = vi.spyOn(window, "confirm");
    const modified = appendLink("/reports");
    const middle = appendLink("/reports");
    const newTab = appendLink("/reports", { target: "_blank" });
    const download = appendLink("/report.pdf", { download: true });
    render(<Guard />);

    fireEvent.click(modified.link, { ctrlKey: true });
    fireEvent.click(middle.link, { button: 1 });
    fireEvent.click(newTab.link);
    fireEvent.click(download.link);

    expect(confirm).not.toHaveBeenCalled();
    expect(modified.onNavigate).toHaveBeenCalledWith(false);
    expect(middle.onNavigate).toHaveBeenCalledWith(false);
    expect(newTab.onNavigate).toHaveBeenCalledWith(false);
    expect(download.onNavigate).toHaveBeenCalledWith(false);
    expect(screen.queryByRole("alertdialog")).toBeNull();
  });

  it("does not prompt for hash navigation within the current document", () => {
    const confirm = vi.spyOn(window, "confirm");
    const { link, onNavigate } = appendLink("#inline-editor");
    render(<Guard />);

    fireEvent.click(link);

    expect(confirm).not.toHaveBeenCalled();
    expect(onNavigate).toHaveBeenCalledWith(false);
    expect(screen.queryByRole("alertdialog")).toBeNull();
  });

  it("keeps the unload warning and removes both listeners when the editor closes", () => {
    const { link, onNavigate } = appendLink("/reports");
    const { rerender } = render(<Guard />);
    const pendingUnload = pendingUnloadEvent();

    window.dispatchEvent(pendingUnload);
    rerender(<Guard enabled={false} />);
    const closedUnload = pendingUnloadEvent();
    window.dispatchEvent(closedUnload);

    expect(pendingUnload.defaultPrevented).toBe(true);
    expect(closedUnload.defaultPrevented).toBe(false);
    fireEvent.click(link);
    expect(onNavigate).toHaveBeenCalledWith(false);
    expect(screen.queryByRole("alertdialog")).toBeNull();
  });

  it("resets permission when the client navigation did not happen", async () => {
    const assign = vi.fn();
    stubLocation(assign);
    const { link } = appendLink("/reports");
    render(<Guard />);
    fireEvent.click(link);
    const dialog = await screen.findByRole("alertdialog", { name: "Leave without saving?" });
    await userEvent.click(within(dialog).getByRole("button", { name: "Leave without saving" }));

    expect(routerPush).toHaveBeenCalledWith("/reports");
    const unload = pendingUnloadEvent();
    window.dispatchEvent(unload);
    expect(unload.defaultPrevented).toBe(true);
  });

  it("does not raise a second unload prompt with the real provider and keeps retained input", async () => {
    const preventedInAssign: { value: boolean | null } = { value: null };
    const assign = vi.fn(() => {
      const unload = pendingUnloadEvent();
      window.dispatchEvent(unload);
      preventedInAssign.value = unload.defaultPrevented;
    });
    stubLocation(assign);
    const { link } = appendLink("https://example.com/report");
    render(
      <WithProviders>
        <RetainedPlan />
        <DirtyAutosave />
        <Guard />
      </WithProviders>,
    );
    await userEvent.click(screen.getByRole("button", { name: "Type" }));
    expect(screen.getByText("Retained reason")).toBeVisible();
    const before = pendingUnloadEvent();
    window.dispatchEvent(before);
    expect(before.defaultPrevented).toBe(true);

    fireEvent.click(link);
    const dialog = await screen.findByRole("alertdialog", { name: "Leave without saving?" });
    await userEvent.click(within(dialog).getByRole("button", { name: "Leave without saving" }));

    expect(assign).toHaveBeenCalledWith("https://example.com/report");
    expect(preventedInAssign.value).toBe(false);
    expect(screen.getByText("Retained reason")).toBeVisible();
  });
});
