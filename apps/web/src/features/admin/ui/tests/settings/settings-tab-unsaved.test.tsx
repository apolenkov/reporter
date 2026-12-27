import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const navigation = vi.hoisted(() => ({
  search: "tab=settings",
  replace: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  usePathname: () => "/admin",
  useRouter: () => ({ replace: navigation.replace }),
  useSearchParams: () => new URLSearchParams(navigation.search),
}));

vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() },
}));

import { buildProxy, renderSettings } from "../../products-tab/settings-tab.fixtures";

beforeEach(() => {
  navigation.search = "tab=settings";
  navigation.replace.mockReset();
});

describe("SettingsTab — unsaved input and unchanged saves", () => {
  it("disables Save with a reason on every unchanged Settings form", async () => {
    renderSettings(buildProxy().proxy);
    const user = userEvent.setup();

    const identitySave = await screen.findByRole("button", { name: /save identity/i });
    await waitFor(() => {
      expect(identitySave).toBeDisabled();
    });
    expect(identitySave).toHaveAccessibleDescription("No changes to save.");

    await user.click(screen.getByRole("tab", { name: "Period rules" }));
    const periodSave = screen.getByRole("button", { name: /save period policy/i });
    expect(periodSave).toBeDisabled();
    expect(periodSave).toHaveAccessibleDescription("No changes to save.");

    await user.click(screen.getByRole("tab", { name: "Timezone" }));
    const reminderSave = screen.getByRole("button", { name: /save reminder defaults/i });
    expect(reminderSave).toBeDisabled();
    expect(reminderSave).toHaveAccessibleDescription("No changes to save.");

    await user.click(screen.getByRole("tab", { name: "Notifications" }));
    const notificationSave = screen.getByRole("button", {
      name: /save notification settings/i,
    });
    expect(notificationSave).toBeDisabled();
    expect(notificationSave).toHaveAccessibleDescription("No changes to save.");

    await user.type(screen.getByLabelText(/notification from-email/i), "reports@example.com");
    expect(notificationSave).toBeEnabled();
  });

  it("asks before a tab switch drops changed Settings input", async () => {
    renderSettings(buildProxy().proxy);
    const user = userEvent.setup();
    const shortName = await screen.findByLabelText(/short name/i);
    await user.clear(shortName);
    await user.type(shortName, "Renamed");

    await user.click(screen.getByRole("tab", { name: "Period rules" }));
    const dialog = await screen.findByRole("alertdialog");
    expect(navigation.replace).not.toHaveBeenCalled();

    await user.click(within(dialog).getByRole("button", { name: "Keep editing" }));
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Identity" })).toHaveAttribute("aria-selected", "true");
    expect(shortName).toHaveValue("Renamed");

    await user.click(screen.getByRole("tab", { name: "Period rules" }));
    const retryDialog = await screen.findByRole("alertdialog");
    await user.click(within(retryDialog).getByRole("button", { name: "Discard" }));
    expect(screen.getByRole("tab", { name: "Period rules" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(navigation.replace).toHaveBeenCalledWith("/admin?tab=settings&settingsTab=periods", {
      scroll: false,
    });
  });

  it("asks before a link takes the admin away from changed input", async () => {
    render(<a href="/reports">Reports</a>);
    renderSettings(buildProxy().proxy);
    const user = userEvent.setup();
    const shortName = await screen.findByLabelText(/short name/i);
    const link = screen.getByRole("link", { name: "Reports" });
    expect(fireEvent.click(link)).toBe(true);
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();

    await user.clear(shortName);
    await user.type(shortName, "Renamed");
    await user.click(link);
    const dialog = await screen.findByRole("alertdialog", { name: "Leave without saving?" });
    await user.click(within(dialog).getByRole("button", { name: "Stay" }));

    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(shortName).toHaveValue("Renamed");
    const closing = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(closing);
    expect(closing.defaultPrevented).toBe(true);
  });

  it("asks before the phone section picker leaves changed input", async () => {
    renderSettings(buildProxy().proxy);
    const user = userEvent.setup();
    const fullName = await screen.findByLabelText(/full name/i);
    await user.type(fullName, " Updated");
    const selector = screen.getByRole("combobox", { name: "Settings section" });

    fireEvent.change(selector, { target: { value: "notifications" } });
    const dialog = await screen.findByRole("alertdialog");
    expect(selector).toHaveValue("identity");
    await user.click(within(dialog).getByRole("button", { name: "Keep editing" }));
    expect(selector).toHaveValue("identity");

    fireEvent.change(selector, { target: { value: "notifications" } });
    const retryDialog = await screen.findByRole("alertdialog");
    await user.click(within(retryDialog).getByRole("button", { name: "Discard" }));
    expect(navigation.replace).toHaveBeenCalledWith(
      "/admin?tab=settings&settingsTab=notifications",
      { scroll: false },
    );
  });

  it("does not ask before leaving Period rules after returning to the saved value", async () => {
    renderSettings(buildProxy().proxy);
    const user = userEvent.setup();
    await user.click(screen.getByRole("tab", { name: "Period rules" }));
    const periodLength = screen.getByLabelText(/period length/i);
    fireEvent.change(periodLength, { target: { value: "8" } });
    fireEvent.change(periodLength, { target: { value: "7" } });
    await user.click(screen.getByRole("tab", { name: "Timezone" }));

    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Timezone" })).toHaveAttribute("aria-selected", "true");
  });

  it.each(["abc", "999999", ""])(
    "asks before leaving Period rules with a period length of %j",
    async (value) => {
      renderSettings(buildProxy().proxy);
      const user = userEvent.setup();
      await user.click(screen.getByRole("tab", { name: "Period rules" }));
      const periodLength = screen.getByLabelText(/period length/i);
      fireEvent.change(periodLength, { target: { value } });
      await user.click(screen.getByRole("tab", { name: "Timezone" }));

      await screen.findByRole("alertdialog");
      expect(periodLength).toHaveValue(value);
    },
  );

  it("treats another spelling of the saved reopen window as unchanged", async () => {
    renderSettings(buildProxy().proxy);
    const user = userEvent.setup();
    await user.click(screen.getByRole("tab", { name: "Period rules" }));
    const reopenWindow = screen.getByLabelText<HTMLInputElement>(/reopen window/i);
    fireEvent.change(reopenWindow, { target: { value: `0${reopenWindow.value}` } });
    expect(screen.getByRole("button", { name: /save period policy/i })).toBeDisabled();
    await user.click(screen.getByRole("tab", { name: "Timezone" }));

    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });

  it("does not ask before leaving Timezone after returning to the saved value", async () => {
    renderSettings(buildProxy().proxy);
    const user = userEvent.setup();
    await user.click(screen.getByRole("tab", { name: "Timezone" }));
    const timezone = screen.getByLabelText(/default timezone/i);
    fireEvent.change(timezone, { target: { value: "Asia/Yekaterinburg" } });
    fireEvent.change(timezone, { target: { value: "Europe/Moscow" } });
    await user.click(screen.getByRole("tab", { name: "Notifications" }));

    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Notifications" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
  });

  it("does not ask before leaving Notifications after clearing the email back", async () => {
    renderSettings(buildProxy().proxy);
    const user = userEvent.setup();
    await user.click(screen.getByRole("tab", { name: "Notifications" }));
    const email = screen.getByLabelText(/notification from-email/i);
    fireEvent.change(email, { target: { value: "temp@example.com" } });
    fireEvent.change(email, { target: { value: "" } });
    await user.click(screen.getByRole("tab", { name: "Identity" }));

    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Identity" })).toHaveAttribute("aria-selected", "true");
  });

  it("returns focus to the phone section picker after dismissing the discard dialog", async () => {
    const matchMedia = vi.fn().mockReturnValue({
      matches: true,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    });
    vi.stubGlobal("matchMedia", matchMedia);
    try {
      renderSettings(buildProxy().proxy);
      const user = userEvent.setup();
      const fullName = await screen.findByLabelText(/full name/i);
      await user.type(fullName, " Updated");
      const selector = screen.getByRole("combobox", { name: "Settings section" });
      fireEvent.change(selector, { target: { value: "notifications" } });
      const dialog = await screen.findByRole("alertdialog");
      await user.click(within(dialog).getByRole("button", { name: "Keep editing" }));

      await waitFor(() => {
        expect(selector).toHaveFocus();
      });
      expect(matchMedia).toHaveBeenCalledWith("(width < 48rem)");
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
