// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";

import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ComponentProps } from "react";
import { describe, expect, it, vi } from "vitest";

import { makeWeeklyReportFixture } from "../../../../test-utils/report-section-fixtures";
import { DashboardRevokeAllControl } from "../dashboard-revoke-all-control";

type ControlProps = ComponentProps<typeof DashboardRevokeAllControl>;

const report = makeWeeklyReportFixture({ periodState: "open", periodStatus: "open" });

async function openConfirmation(onRevokeAll: ControlProps["onRevokeAll"]) {
  const control = (props: Partial<ControlProps> = {}) => (
    <DashboardRevokeAllControl
      pending={false}
      report={report}
      submittedCount={3}
      onRevokeAll={onRevokeAll}
      {...props}
    />
  );
  const { rerender } = render(control());
  await userEvent.click(screen.getByRole("button", { expanded: false }));
  await userEvent.click(screen.getByTestId("revoke-all-button"));
  return {
    update: (props: Partial<ControlProps>) => {
      rerender(control(props));
    },
  };
}

const confirm = () => userEvent.click(screen.getByRole("button", { name: "Revoke 3 submissions" }));

describe("DashboardRevokeAllControl", () => {
  it("closes the menu on Escape and returns focus to its button", async () => {
    render(
      <DashboardRevokeAllControl
        pending={false}
        report={report}
        submittedCount={3}
        onRevokeAll={vi.fn()}
      />,
    );
    const trigger = screen.getByRole("button", { expanded: false });
    await userEvent.click(trigger);
    expect(screen.getByTestId("revoke-all-button")).toBeVisible();

    await userEvent.keyboard("{Escape}");

    expect(screen.queryByTestId("revoke-all-button")).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });

  it("sends nothing when the confirmation is cancelled", async () => {
    const onRevokeAll = vi.fn();
    await openConfirmation(onRevokeAll);

    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));

    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(onRevokeAll).not.toHaveBeenCalled();
  });

  it("keeps the confirmation open while the request is in flight", async () => {
    const onRevokeAll = vi.fn();
    const { update } = await openConfirmation(onRevokeAll);
    await confirm();
    expect(onRevokeAll).toHaveBeenCalledExactlyOnceWith(report.reportId, expect.any(Function));

    // A refetch can empty the list before the answer arrives.
    update({ pending: true, submittedCount: 0 });

    expect(screen.getByRole("alertdialog")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Cancel" })).toBeDisabled();
  });

  it("closes the confirmation when the server accepts the request", async () => {
    // Positional contract: a later parameter is the one read, so this slot cannot be dropped.
    await openConfirmation((_reportId, onSuccess) => {
      onSuccess();
    });
    await confirm();

    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });

  it("shows the reason of a refused request with Retry", async () => {
    const { update } = await openConfirmation(vi.fn());
    await confirm();

    update({ failure: "Period is already published" });

    expect(screen.getByRole("alert")).toHaveTextContent("Period is already published");
    expect(screen.getByRole("button", { name: "Retry" })).toBeEnabled();
  });
});
