// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";

import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { AdminActionLogEvent } from "@weeklyreport/shared";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { I18nProvider } from "../../../../i18n/provider";
import { ActionLogCard, ActionLogRow } from "../action-log-row";

const { copyToClipboard } = vi.hoisted(() => ({
  copyToClipboard: vi.fn<(_: string) => Promise<boolean>>(),
}));
vi.mock("../../../../shared/lib/runtime/clipboard", () => ({ copyToClipboard }));

const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-/u;
const ACTOR_ID = "3f2b8c1a-9d4e-4f6a-8b2c-5e7d9a1c4b6f";

const EVENT: AdminActionLogEvent = {
  id: "action-1",
  createdAt: "2026-08-14T10:15:30.000Z",
  userId: "full-admin-user-id",
  role: "admin",
  procedure: "admin.saveUser",
  targetId: "full-target-user-id",
  status: "fail",
  reason: "BAD_REQUEST",
  ip: "127.0.0.1",
  correlationId: "request-1",
  durationMs: 18,
};

function renderRow() {
  return render(
    <table>
      <tbody>
        <ActionLogRow row={EVENT} timeZone="Europe/Moscow" />
      </tbody>
    </table>,
  );
}

describe("ActionLogRow details", () => {
  beforeEach(() => {
    copyToClipboard.mockReset();
    copyToClipboard.mockResolvedValue(true);
  });

  it("opens and closes the labelled region from the same keyboard control", async () => {
    const user = userEvent.setup();
    renderRow();
    const trigger = screen.getByRole("button", {
      name: /details: show/i,
    });

    expect(trigger).toHaveAttribute("data-reveal-independence", "source-bound-row-local");
    expect(trigger).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("region", { name: /action details/i })).toBeNull();
    expect(screen.getByText("Saved user")).toBeInTheDocument();
    expect(screen.getByText("Invalid data")).toBeInTheDocument();
    expect(screen.getByText("Error")).toHaveAttribute("data-tone", "destructive");
    expect(screen.queryByText("full-target-user-id")).toBeNull();
    expect(screen.queryByText("BAD_REQUEST")).toBeNull();
    expect(screen.queryByText("request-1")).toBeNull();

    trigger.focus();
    await user.keyboard("{Enter}");

    expect(trigger).toHaveAttribute("aria-expanded", "true");
    expect(trigger).toHaveFocus();
    const region = screen.getByRole("region", { name: /action details/i });
    expect(region).toHaveTextContent("full-admin-user-id");
    expect(within(region).getByText("full-target-user-id")).toBeInTheDocument();
    expect(within(region).getByText("request-1")).toBeInTheDocument();
    expect(
      within(region).getByRole("button", { name: /copy reference id request-1/i }),
    ).toBeInTheDocument();
    expect(within(region).getByText("127.0.0.1")).toBeInTheDocument();
    expect(within(region).getByText("18 ms")).toBeInTheDocument();
    expect(within(region).getByText(/MSK/)).toBeInTheDocument();
    expect(within(region).getByText(/2026-08-14T10:15:30\.000Z/)).toBeInTheDocument();

    await user.keyboard("{Enter}");
    expect(trigger).toHaveAttribute("aria-expanded", "false");
    expect(trigger).toHaveFocus();
    expect(screen.queryByRole("region", { name: /action details/i })).toBeNull();
  });

  it("copies exact safe JSON and announces success without moving focus", async () => {
    const user = userEvent.setup();
    renderRow();
    await user.click(screen.getByRole("button", { name: /details: show/i }));
    const copyButton = screen.getByRole("button", {
      name: /copy action details/i,
    });

    await user.click(copyButton);

    expect(copyToClipboard).toHaveBeenCalledOnce();
    const copied = copyToClipboard.mock.calls[0]?.[0];
    expect(JSON.parse(copied ?? "{}")).toEqual(EVENT);
    expect(copyButton).toHaveFocus();
    expect(screen.getByRole("status")).toHaveTextContent("Copied");
  });

  it("opens the mobile card details from a shared button", async () => {
    const user = userEvent.setup();
    render(
      <ul>
        <ActionLogCard row={EVENT} timeZone="Europe/Moscow" />
      </ul>,
    );
    const trigger = screen.getByRole("button", { name: /saved user/i });
    expect(trigger).toHaveAttribute("data-slot", "button");
    await user.click(trigger);
    expect(trigger).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("region", { name: /action details/i })).toBeInTheDocument();
  });

  it("announces clipboard failure and keeps the disclosure open", async () => {
    copyToClipboard.mockResolvedValueOnce(false);
    const user = userEvent.setup();
    renderRow();
    const trigger = screen.getByRole("button", {
      name: /details: show/i,
    });
    await user.click(trigger);

    await user.click(screen.getByRole("button", { name: /copy action details/i }));

    expect(screen.getByRole("status")).toHaveTextContent("Copy failed");
    expect(trigger).toHaveAttribute("aria-expanded", "true");
  });
});

describe("ActionLogRow actor without a name", () => {
  beforeEach(() => {
    copyToClipboard.mockReset();
    copyToClipboard.mockResolvedValue(true);
  });

  it("says in words who it was and keeps the id in the details, with a copy control", async () => {
    const user = userEvent.setup();
    render(
      <table>
        <tbody>
          <ActionLogRow
            row={{ ...EVENT, userId: ACTOR_ID }}
            userName={null}
            timeZone="Europe/Moscow"
          />
        </tbody>
      </table>,
    );
    const row = screen.getByRole("row");
    expect(row).toHaveTextContent("Deleted user");
    expect(row.textContent).not.toMatch(UUID);

    await user.click(screen.getByRole("button", { name: /details: show/i }));
    expect(screen.getByText(ACTOR_ID)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: `Copy user id ${ACTOR_ID}` }));
    expect(copyToClipboard).toHaveBeenCalledWith(ACTOR_ID);
  });

  it.each([
    { locale: "en", userId: "system", userName: null, words: "System" },
    { locale: "en", userId: "anonymous", userName: null, words: "Not signed in" },
    { locale: "en", userId: ACTOR_ID, userName: undefined, words: "Name not loaded" },
    { locale: "ru", userId: ACTOR_ID, userName: null, words: "Удалённый пользователь" },
    { locale: "ru", userId: "system", userName: undefined, words: "Система" },
  ] as const)("names the actor in $locale for $userId", ({ locale, userId, userName, words }) => {
    render(
      <I18nProvider initialLocale={locale}>
        <ul>
          <ActionLogCard row={{ ...EVENT, userId }} userName={userName} timeZone="Europe/Moscow" />
        </ul>
      </I18nProvider>,
    );
    const card = screen.getByRole("listitem");
    expect(card).toHaveTextContent(words);
    expect(card.textContent).not.toMatch(UUID);
  });
});
