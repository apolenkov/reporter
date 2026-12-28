import { render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";

import { PolicyRow } from "./policy-row";
import { policyDeadline } from "./reminders-tab/reminders-tab.fixtures";

it("keeps a scheduled send after the policy cutoff today", () => {
  const policy = { ...policyDeadline, validUntil: new Date("2026-05-07T06:00:00Z") };
  const rule = { policyId: policy.id, active: true, fireAt: new Date("2026-05-07T10:00:00Z") };
  render(
    <PolicyRow
      policy={policy}
      derivedRules={[rule]}
      isBusy={false}
      now={new Date("2026-05-07T09:00:00Z")}
      timeZone="Europe/Moscow"
      onToggleActive={vi.fn()}
      onEdit={vi.fn()}
      onRemove={vi.fn()}
    />,
  );
  expect(screen.getByTestId(`policy-row-${policy.id}`)).toHaveTextContent(
    /Next send: Thu, May 7, 1:00\sPM MSK/u,
  );
});
