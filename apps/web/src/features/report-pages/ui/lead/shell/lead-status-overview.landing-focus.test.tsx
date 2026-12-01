import { render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";

import {
  pollUntil,
  REPORT_ID,
  Wrapper,
} from "./__tests__/lead-status-overview.fixtures";
import { LeadForm } from "./lead-form";

vi.mock("next/navigation", () => ({
  usePathname: () => `/reporter/report/${REPORT_ID}`,
  useRouter: () => ({ replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

const THIS_WEEK_ENTRY = /^Add what happened — .+, This week$/;

it("lands an editable report with the first This week entry line focused and units expanded", async () => {
  render(
    <Wrapper>
      <LeadForm reportId={REPORT_ID} mode="overview" />
    </Wrapper>,
  );
  const [first] = await screen.findAllByRole("textbox", {
    name: THIS_WEEK_ENTRY,
  });
  await pollUntil(() => expect(first).toHaveFocus());
  for (const toggle of screen.getAllByRole("button", { name: /^Collapse / }))
    expect(toggle).toHaveAttribute("aria-expanded", "true");
});

it("leaves focus alone on a read-only report", async () => {
  render(
    <Wrapper submitted>
      <LeadForm reportId={REPORT_ID} mode="overview" />
    </Wrapper>,
  );
  expect(await screen.findByText("This report is read-only.")).toBeVisible();
  expect(screen.queryByRole("textbox", { name: THIS_WEEK_ENTRY })).toBeNull();
  expect(document.activeElement).toBe(document.body);
});

it("does not take focus from a control the user already focused", async () => {
  render(
    <>
      <button type="button">Elsewhere</button>
      <Wrapper>
        <LeadForm reportId={REPORT_ID} mode="overview" />
      </Wrapper>
    </>,
  );
  const elsewhere = screen.getByRole("button", { name: "Elsewhere" });
  elsewhere.focus();
  await screen.findAllByRole("textbox", { name: THIS_WEEK_ENTRY });
  await new Promise((resolve) => setTimeout(resolve, 50));
  expect(elsewhere).toHaveFocus();
});
