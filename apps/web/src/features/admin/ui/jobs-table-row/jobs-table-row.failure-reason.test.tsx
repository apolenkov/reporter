import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { I18nProvider } from "../../../../i18n/provider";
import { JobsTableRow } from "./jobs-table-row";

const { copyToClipboard } = vi.hoisted(() => ({
  copyToClipboard: vi.fn<(_: string) => Promise<boolean>>(() => Promise.resolve(true)),
}));
vi.mock("../../../../shared/lib/runtime/clipboard", () => ({ copyToClipboard }));

const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-/u;
// The emoji guards that the details keep the reason byte for byte.
const REASON = `${"x".repeat(78)}😀 no export 3f2b8c1a-9d4e-4f6a-8b2c-5e7d9a1c4b6f downstream`;

function renderRow(locale: "en" | "ru") {
  render(
    <I18nProvider initialLocale={locale}>
      <table>
        <tbody>
          <JobsTableRow
            timeZone="Europe/Moscow"
            job={{
              id: "job-unicode",
              name: "sendReminder",
              failedReason: REASON,
              stacktrace: [],
              attemptsMade: 1,
              timestamp: 0,
            }}
            isRetrying={false}
            retryDisabled={false}
            isRemoving={false}
            removeDisabled={false}
            onRetry={vi.fn()}
            onRemove={vi.fn()}
          />
        </tbody>
      </table>
    </I18nProvider>,
  );
}

describe("JobsTableRow failure reason", () => {
  it.each([
    ["en", "The job failed"],
    ["ru", "Задача завершилась ошибкой"],
  ] as const)("says the failure in words in the row (%s)", (locale, words) => {
    renderRow(locale);

    const row = screen.getByTestId("jobs-row-job-unicode");
    expect(row).toHaveTextContent(words);
    expect(row).not.toHaveTextContent("downstream");
    expect(row.textContent).not.toMatch(UUID);
  });

  it("keeps the exact reason in the details and copies it", async () => {
    const user = userEvent.setup();
    renderRow("en");

    await user.click(screen.getByRole("button", { name: /Details: show job/u }));
    expect(screen.getByText(REASON)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Copy error text" }));
    expect(copyToClipboard).toHaveBeenCalledWith(REASON);
  });
});
