// @vitest-environment jsdom
// The publish confirmation states what a publication freezes
// (openspec: period-lifecycle-ui).
import "@testing-library/jest-dom/vitest";

import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ComponentProps } from "react";
import { describe, expect, it, vi } from "vitest";

import { I18nProvider } from "../../../../i18n/provider";
import { PublishConfirmDialog } from "./publish-confirm-dialog";

type State = ComponentProps<typeof PublishConfirmDialog>["state"];

function renderDialog(state: State, locale: "en" | "ru" = "en") {
  render(
    <I18nProvider initialLocale={locale}>
      <PublishConfirmDialog
        open
        periodLabel="Week 16, 13–19 Apr, 2026"
        state={state}
        isPending={false}
        onConfirm={vi.fn()}
        onCancel={vi.fn()}
      />
    </I18nProvider>,
  );
  return screen.getByRole("alertdialog");
}

const gaps = {
  status: "ready",
  facts: { submitted: 5, total: 10, readiness: { approved: 0, reopenRequests: 1 } },
} as const;

describe("PublishConfirmDialog", () => {
  it("names the period and shows the gaps across every group", () => {
    const dialog = renderDialog(gaps);

    expect(dialog).toHaveTextContent("Week 16, 13–19 Apr, 2026");
    expect(dialog).toHaveTextContent("Readiness across all groups");
    expect(dialog).toHaveTextContent("Submitted5 of 10");
    expect(dialog).toHaveTextContent("Approved0 of 5");
    expect(dialog).toHaveTextContent("Reopen requests1");
    expect(dialog).toHaveTextContent("5 submitted sections have not been approved.");
    expect(dialog).toHaveTextContent("Publishing does not close reopen requests.");
    expect(screen.getByRole("button", { name: "Publish anyway" })).toBeEnabled();
  });

  it("reads the counts out with the dialog", () => {
    expect(renderDialog(gaps)).toHaveAccessibleDescription(/5\s+of\s+10.*0\s+of\s+5/u);
  });

  it("confirms a complete week without a warning", () => {
    const dialog = renderDialog({
      status: "ready",
      facts: { submitted: 6, total: 6, readiness: { approved: 6, reopenRequests: 0 } },
    });

    expect(dialog).not.toHaveTextContent("will appear empty");
    expect(dialog).not.toHaveTextContent("not been approved");
    expect(screen.getByRole("button", { name: "Publish" })).toBeEnabled();
  });

  it("calls missing review data unavailable, never zero", () => {
    const dialog = renderDialog({ status: "ready", facts: { submitted: 6, total: 6 } });

    expect(dialog).toHaveTextContent("ApprovedUnavailable");
    expect(dialog).toHaveTextContent("Reopen requestsUnavailable");
    expect(dialog).toHaveTextContent("Review readiness is unavailable.");
    expect(screen.getByRole("button", { name: "Publish anyway" })).toBeEnabled();
  });

  it("does not warn about reviewing submitted sections when there are none to review", () => {
    const dialog = renderDialog({ status: "ready", facts: { submitted: 0, total: 6 } });
    expect(dialog).not.toHaveTextContent("Review readiness is unavailable.");
    expect(dialog).toHaveTextContent("Publish requires at least one submitted section.");
    expect(dialog).toHaveTextContent("ApprovedUnavailable");
    expect(screen.getByRole("button", { name: "Publish anyway" })).toBeDisabled();
  });

  it.each([
    [1, "Не проверен 1 отправленный раздел."],
    [2, "Не проверено 2 отправленных раздела."],
    [5, "Не проверено 5 отправленных разделов."],
    [11, "Не проверено 11 отправленных разделов."],
    [21, "Не проверен 21 отправленный раздел."],
  ] as const)("agrees with the Russian count of unapproved sections (%i)", (count, expected) => {
    const facts = {
      submitted: 22,
      total: 22,
      readiness: { approved: 22 - count, reopenRequests: 0 },
    };
    expect(renderDialog({ status: "ready", facts }, "ru")).toHaveTextContent(expected);
  });

  it("cannot confirm while the counts load", () => {
    renderDialog({ status: "loading" });

    expect(screen.getByRole("status")).toHaveTextContent("Loading readiness…");
    expect(screen.getByRole("button", { name: "Publish anyway" })).toBeDisabled();
  });

  it("offers to load failed counts again and cannot confirm without them", async () => {
    const onReload = vi.fn();
    renderDialog({ status: "error", onReload });

    expect(screen.getByRole("alert")).toHaveTextContent("Readiness could not be loaded.");
    expect(screen.getByRole("button", { name: "Publish anyway" })).toBeDisabled();
    await userEvent.click(screen.getByRole("button", { name: "Load again" }));
    expect(onReload).toHaveBeenCalledOnce();
  });

  it("cannot confirm a report without a submitted section", () => {
    const dialog = renderDialog({
      status: "ready",
      facts: { submitted: 0, total: 6, readiness: { approved: 0, reopenRequests: 0 } },
    });

    expect(dialog).toHaveTextContent("Publish requires at least one submitted section.");
    expect(screen.getByRole("button", { name: "Publish anyway" })).toBeDisabled();
  });
});
