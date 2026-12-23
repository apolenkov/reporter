import "@testing-library/jest-dom/vitest";

import { render, screen } from "@testing-library/react";
import { createRef } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { DecisionEditDialogFields } from "../decision-edit-dialog-fields";

vi.mock("../../../../shared/lib/auth/session-provider", () => ({
  useOrganizationTimeZone: () => "Europe/Moscow",
}));

function renderWithDeadline(deadline: string) {
  render(
    <DecisionEditDialogFields
      text=""
      onTextChange={vi.fn()}
      textError={undefined}
      textRef={createRef()}
      deadline={deadline}
      onDeadlineChange={vi.fn()}
      impact=""
      onImpactChange={vi.fn()}
      impactError={undefined}
      impactRef={createRef()}
      impactOptional
      parent={{ kind: "activity", id: "act-1" }}
      products={[]}
      activities={[{ id: "act-1", name: "Support duty" }]}
      onParentChange={vi.fn()}
      isActivityParent
      stageNames={[]}
      availableStages={[]}
      isDeadEnd={false}
      stageError={undefined}
      headerProductName=""
      onStageChange={vi.fn()}
    />,
  );
}

describe("DecisionEditDialogFields past deadline", () => {
  beforeEach(() => {
    vi.stubEnv("TZ", "America/New_York");
    vi.useFakeTimers({ toFake: ["Date"] });
    // Already 2 July for the organization, still 1 July in UTC and in the browser.
    vi.setSystemTime(new Date("2026-07-01T22:30:00.000Z"));
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
  });

  it("warns about the day that has ended for the organization", () => {
    renderWithDeadline("2026-07-01");

    expect(screen.getByRole("status")).toBeVisible();
  });

  it("does not warn about the organization's today", () => {
    renderWithDeadline("2026-07-02");

    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });
});
