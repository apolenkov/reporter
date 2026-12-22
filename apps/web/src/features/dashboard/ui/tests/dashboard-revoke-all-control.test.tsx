// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";

import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { makeWeeklyReportFixture } from "../../../../test-utils/report-section-fixtures";
import { DashboardRevokeAllControl } from "../dashboard-revoke-all-control";

const report = makeWeeklyReportFixture({ periodState: "open", periodStatus: "open" });

async function openConfirmation(onRevokeAll: (reportId: string) => void) {
  render(
    <DashboardRevokeAllControl
      pending={false}
      report={report}
      submittedCount={3}
      onRevokeAll={onRevokeAll}
    />,
  );
  await userEvent.click(screen.getByRole("button", { expanded: false }));
  await userEvent.click(screen.getByTestId("revoke-all-button"));
  return screen.getByRole("alertdialog");
}

describe("DashboardRevokeAllControl", () => {
  it("sends nothing when the confirmation is cancelled", async () => {
    const onRevokeAll = vi.fn();
    await openConfirmation(onRevokeAll);

    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));

    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(onRevokeAll).not.toHaveBeenCalled();
  });

  it("closes the confirmation as soon as the request is sent", async () => {
    const onRevokeAll = vi.fn();
    await openConfirmation(onRevokeAll);

    await userEvent.click(screen.getByRole("button", { name: "Revoke 3 submissions" }));

    expect(onRevokeAll).toHaveBeenCalledExactlyOnceWith(report.reportId);
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });
});
