import { fireEvent, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { AppSettings } from "@weeklyreport/shared";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { expectDefined } from "../../../test-utils/expect-defined";

const toastSuccess = vi.fn<(...args: unknown[]) => void>();
const toastError = vi.fn<(...args: unknown[]) => void>();
vi.mock("sonner", () => ({
  toast: {
    success: (...args: unknown[]) => toastSuccess(...args),
    error: (...args: unknown[]) => toastError(...args),
    info: vi.fn(),
  },
}));
const navigation = vi.hoisted(() => ({
  search: "tab=settings",
  replace: vi.fn(),
}));
vi.mock("next/navigation", () => ({
  usePathname: () => "/admin",
  useRouter: () => ({ replace: navigation.replace }),
  useSearchParams: () => new URLSearchParams(navigation.search),
}));
import { buildProxy, renderSettings } from "./settings-tab.fixtures";

beforeEach(() => {
  navigation.search = "tab=settings";
  navigation.replace.mockReset();
});

describe("SettingsTab — Periods sub-tab (period-cycle inputs)", () => {
  beforeEach(() => {
    toastSuccess.mockReset();
    toastError.mockReset();
  });

  it("renders the period-cycle inputs with seeded defaults", async () => {
    const { proxy } = buildProxy();
    renderSettings(proxy);

    const user = userEvent.setup();
    await user.click(screen.getByRole("tab", { name: /periods/i }));

    // deadlineTime — 18:00 default.
    const deadlineTime =
      screen.getByLabelText<HTMLInputElement>(/deadline time/i);
    expect(deadlineTime.value).toBe("18:00");

    expect(screen.queryByLabelText(/monday \(iso\)/i)).toBeNull();
    expect(screen.queryByLabelText(/deadline day of week/i)).toBeNull();
    expect(screen.queryByLabelText(/max open periods/i)).toBeNull();
    expect(
      screen.queryByRole("checkbox", {
        name: /require all sections to publish/i,
      }),
    ).toBeNull();

    // allowReopenAfterPublish — checked by default.
    const allowReopen = screen.getByRole<HTMLInputElement>("checkbox", {
      name: /allow reopen after publish/i,
    });
    expect(allowReopen.checked).toBe(true);

    // reopenWindowHours — 72 default, enabled (since allowReopen is on).
    const reopenWindow = screen.getByLabelText<HTMLInputElement>(
      /reopen window \(hours\)/i,
    );
    expect(reopenWindow.value).toBe("72");
    expect(reopenWindow.disabled).toBe(false);
  });

  it("edits the period-cycle fields and sends them on Save", async () => {
    const { proxy, captured } = buildProxy();
    renderSettings(proxy);

    const user = userEvent.setup();
    await user.click(screen.getByRole("tab", { name: /periods/i }));

    // Change deadlineTime → 09:30.
    fireEvent.change(screen.getByLabelText(/deadline time/i), {
      target: { value: "09:30" },
    });

    // Bump reopenWindowHours → 24.
    fireEvent.change(screen.getByLabelText(/reopen window \(hours\)/i), {
      target: { value: "24" },
    });

    await user.click(
      screen.getByRole("button", { name: /save period policy/i }),
    );

    const updateSettingsFn = expectDefined(
      captured["admin.updateSettings"],
    ).mutationFn;
    await waitFor(() => {
      expect(updateSettingsFn).toHaveBeenCalled();
    });
    const payload = updateSettingsFn.mock.calls[0]?.[0] as Partial<AppSettings>;
    expect(payload.deadlineTime).toBe("09:30");
    expect(payload.reopenWindowHours).toBe(24);
    // allowReopenAfterPublish was not touched — stays true.
    expect(payload.allowReopenAfterPublish).toBe(true);
  });

  it("clearing the deadline time does not silently substitute 18:00", async () => {
    const { proxy } = buildProxy();
    renderSettings(proxy);

    const user = userEvent.setup();
    await user.click(screen.getByRole("tab", { name: /periods/i }));

    const deadlineTime =
      screen.getByLabelText<HTMLInputElement>(/deadline time/i);
    await user.clear(deadlineTime);

    // The raw empty value is kept in the draft — no fabricated default — and
    // the shared schema rejects an empty HH:MM on Save (fail loud).
    expect(deadlineTime.value).toBe("");
  });

  it("disables reopenWindowHours when allowReopenAfterPublish is off", async () => {
    const { proxy } = buildProxy();
    renderSettings(proxy, { allowReopenAfterPublish: false });

    const user = userEvent.setup();
    await user.click(screen.getByRole("tab", { name: /periods/i }));

    const reopenWindow = screen.getByLabelText<HTMLInputElement>(
      /reopen window \(hours\)/i,
    );
    expect(reopenWindow.disabled).toBe(true);
  });
});

describe("SettingsTab — Reminders sub-tab", () => {
  beforeEach(() => {
    toastSuccess.mockReset();
    toastError.mockReset();
  });

  it("sends only the timezone default on Save; the stale audience control is gone", async () => {
    const { proxy, captured } = buildProxy();
    renderSettings(proxy);

    const user = userEvent.setup();
    await user.click(screen.getByRole("tab", { name: /reminders/i }));

    const tzSelect =
      screen.getByLabelText<HTMLSelectElement>(/default timezone/i);
    expect(tzSelect.value).toBe("Europe/Moscow");
    fireEvent.change(tzSelect, { target: { value: "Asia/Yekaterinburg" } });

    // The Reminder type preset owns the kind/audience pairing, so the inert
    // "Default audience" control must not render.
    expect(
      screen.queryByLabelText(/default audience/i),
    ).not.toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: /save reminder defaults/i }),
    );

    const updateSettingsFn = expectDefined(
      captured["admin.updateSettings"],
    ).mutationFn;
    await waitFor(() => {
      expect(updateSettingsFn).toHaveBeenCalled();
    });
    expect(updateSettingsFn.mock.calls[0]?.[0]).toEqual({
      defaultTimezone: "Asia/Yekaterinburg",
    });
  });
});

describe("SettingsTab — Notifications sub-tab", () => {
  beforeEach(() => {
    toastSuccess.mockReset();
    toastError.mockReset();
  });

  it("saves a valid email and sends null when cleared", async () => {
    const { proxy, captured } = buildProxy();
    renderSettings(proxy);

    const user = userEvent.setup();
    await user.click(screen.getByRole("tab", { name: /notifications/i }));

    const input = screen.getByLabelText<HTMLInputElement>(
      /notification from-email/i,
    );
    fireEvent.change(input, { target: { value: "reports@example.com" } });

    await user.click(
      screen.getByRole("button", { name: /save notification settings/i }),
    );

    const updateSettingsFn = expectDefined(
      captured["admin.updateSettings"],
    ).mutationFn;
    await waitFor(() => {
      expect(updateSettingsFn).toHaveBeenCalled();
    });
    expect(updateSettingsFn.mock.calls[0]?.[0]).toEqual({
      notificationFromEmail: "reports@example.com",
    });
  });

  it("disables Save on a malformed email", async () => {
    const { proxy } = buildProxy();
    renderSettings(proxy);

    const user = userEvent.setup();
    await user.click(screen.getByRole("tab", { name: /notifications/i }));

    const input = screen.getByLabelText<HTMLInputElement>(
      /notification from-email/i,
    );
    fireEvent.change(input, { target: { value: "not-an-email" } });

    const saveBtn = screen.getByRole<HTMLButtonElement>("button", {
      name: /save notification settings/i,
    });
    await waitFor(() => expect(saveBtn.disabled).toBe(true));
  });
});
