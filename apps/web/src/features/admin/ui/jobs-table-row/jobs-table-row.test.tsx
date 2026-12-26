import { render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { JobsTableRow } from "./jobs-table-row";

const TIME_ZONE = "Europe/Moscow";
const TIMESTAMP_CELL_INDEX = 2;

function renderRow(timestamp: number, isRemoving = false): string {
  render(
    <table>
      <tbody>
        <JobsTableRow
          job={{
            id: "job-1",
            name: "sendReminder",
            failedReason: "boom",
            stacktrace: [],
            attemptsMade: 2,
            timestamp,
          }}
          timeZone={TIME_ZONE}
          isRetrying={false}
          retryDisabled={false}
          isRemoving={isRemoving}
          removeDisabled={false}
          onRetry={vi.fn()}
          onRemove={vi.fn()}
        />
      </tbody>
    </table>,
  );
  const cells = screen.getByTestId("jobs-row-job-1").querySelectorAll("td");
  // ICU separates the meridiem with a narrow no-break space.
  return (cells[TIMESTAMP_CELL_INDEX]?.textContent ?? "").replaceAll(/\s/g, " ");
}

it.each([false, true])("keeps action spacing during deletion (%s)", (busy) => {
  renderRow(1, busy);
  const group = screen.getByRole("button", { name: /Retry job/ }).parentElement;
  expect(group).toHaveClass("flex", "gap-2");
  expect(group?.children).toHaveLength(2);
  if (busy) {
    const removing = screen.getByRole("button", { name: "Deleting…" });
    expect(removing).toHaveTextContent("Delete");
    expect(removing.querySelector("svg")).toHaveClass("absolute");
    expect(removing.querySelector(".invisible")).toBeNull();
  }
  expect(group?.parentElement).toHaveClass("pr-2");
  expect(group?.parentElement?.nextElementSibling).toHaveClass("pl-2");
});

describe("JobsTableRow timestamp cell", () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: new Date("2026-12-23T09:00:00.000Z") });
    vi.stubEnv("TZ", "America/New_York");
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
  });

  it("renders an epoch-milliseconds timestamp on the organization clock", () => {
    expect(renderRow(Date.UTC(2026, 6, 26, 9, 5))).toBe("Sun, Jul 26, 12:05 PM MSK");
  });

  it("renders a midnight timestamp with an explicit hour", () => {
    expect(renderRow(Date.UTC(2026, 11, 31, 0, 0))).toBe("Thu, Dec 31, 3:00 AM MSK");
  });

  it("shows the year when the moment is in another organization year", () => {
    expect(renderRow(Date.UTC(2026, 11, 31, 22, 30))).toBe("Fri, Jan 1, 2027, 1:30 AM MSK");
  });

  it.each([[0], [-1], [Number.NaN], [Number.POSITIVE_INFINITY]])(
    "renders %o as the em-dash sentinel",
    (timestamp) => {
      expect(renderRow(timestamp)).toBe("—");
    },
  );

  it("says the row is being deleted while the request runs", () => {
    renderRow(Date.UTC(2026, 6, 26, 9, 5), true);

    expect(screen.getByRole("button", { name: /Deleting…/ })).toBeInTheDocument();
  });

  it("includes the job time in the retry, remove and details names", () => {
    renderRow(Date.UTC(2026, 6, 26, 9, 5));

    expect(
      screen.getByRole("button", { name: /Retry job from Sun, Jul 26, 12:05 PM MSK/ }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Delete failed job from Sun, Jul 26, 12:05 PM MSK/ }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Details: show job Sun, Jul 26, 12:05 PM MSK/ }),
    ).toBeInTheDocument();
  });
});
