import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { I18nProvider } from "../../../../i18n/provider";
import { CreatePeriodFields } from "../periods-action-icon-row/periods-tab-dialog-fields";

describe("CreatePeriodFields — shared form controls", () => {
  it("draws every period field with the shared Field and Input", () => {
    render(
      <I18nProvider initialLocale="en">
        <CreatePeriodFields
          envelopeFrozen={false}
          periodStart=""
          periodStartError={null}
          onPeriodStartChange={vi.fn()}
          periodEnd=""
          onPeriodEndChange={vi.fn()}
          isEdit={false}
          periodEndError={null}
          deadline=""
          onDeadlineChange={vi.fn()}
          deadlineError={null}
          deadlineClearHint={null}
          timeZone="Europe/Moscow"
          weekLabel=""
          onWeekLabelChange={vi.fn()}
        />
      </I18nProvider>,
    );

    const controls = ["start", "end", "deadline", "label"].map((name) =>
      screen.getByTestId(`periods-create-${name}`),
    );
    for (const control of controls) {
      expect(control).toHaveAttribute("data-slot", "input");
      expect(control.closest('[data-slot="field"]')?.querySelector("label")).toHaveAttribute(
        "for",
        control.id,
      );
    }
    expect(controls[0]).toBeRequired();
  });
});
