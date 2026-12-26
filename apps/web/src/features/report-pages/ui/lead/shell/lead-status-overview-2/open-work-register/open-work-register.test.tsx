import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { PageStaleContext } from "../../../../../../../shared/ui/feedback/stale-data/page-stale";
import { OpenWorkRegister } from "./open-work-register";
import type { OpenWorkRegisterItem } from "./open-work-register-model";

function item(status: "paused" | "postponed"): OpenWorkRegisterItem {
  const stableId =
    status === "paused"
      ? "50000000-0000-4000-8000-000000000001"
      : "50000000-0000-4000-8000-000000000002";
  return {
    key: stableId,
    periodLabel: "Jul 6–12, 2026",
    automaticPauseReason: null,
    action:
      status === "paused"
        ? { kind: "resume", label: "Resume paused work" }
        : { kind: "replan", label: "Replan deferred work" },
    occurrence: {
      source: "published",
      reportId: "50000000-0000-4000-8000-000000000003",
      reportSectionId: "50000000-0000-4000-8000-000000000004",
      periodStart: new Date("2026-07-06T00:00:00.000Z"),
      periodEnd: new Date("2026-07-12T00:00:00.000Z"),
      parent: {
        kind: "product",
        id: "50000000-0000-4000-8000-000000000005",
        name: "Payments",
      },
      item: {
        id: "50000000-0000-4000-8000-000000000006",
        stableId,
        projectId: "50000000-0000-4000-8000-000000000005",
        activityId: null,
        type: status === "paused" ? "current" : "next",
        text: status === "paused" ? "Provider rollout" : "Invoice review",
        tag: "delivery",
        workflowStatus: status,
        carriedOver: false,
        pausedReason: status === "paused" ? "Waiting for legal" : null,
        stageNames: ["Development"],
      },
    },
  };
}

function expandRegister(count: number) {
  fireEvent.click(screen.getByText(`${count} earlier open ${count === 1 ? "item" : "items"}`));
}

describe("OpenWorkRegister collapse", () => {
  it("renders one collapsed disclosure line with the count and reveals items on expand", () => {
    render(
      <OpenWorkRegister
        query={{
          openItems: [item("paused"), item("postponed")],
          terminalItems: [],
          isLoading: false,
          error: null,
          retry: vi.fn(),
        }}
        actionsDisabled={false}
        disabledReason={null}
        onOpen={vi.fn()}
      />,
    );
    const summary = screen.getByText("2 earlier open items");
    expect(summary).toBeVisible();
    expect(summary.closest("details")).not.toHaveAttribute("open");
    expect(screen.queryByText("Provider rollout", { exact: false })).not.toBeVisible();
    fireEvent.click(summary);
    expect(screen.getByText(/Provider rollout/)).toBeVisible();
  });

  it("renders nothing when no earlier work exists", () => {
    const { container } = render(
      <OpenWorkRegister
        query={{
          openItems: [],
          terminalItems: [],
          isLoading: false,
          error: null,
          retry: vi.fn(),
        }}
        actionsDisabled={false}
        disabledReason={null}
        onOpen={vi.fn()}
      />,
    );
    expect(container).toBeEmptyDOMElement();
  });
});

describe("OpenWorkRegister disabled actions (R64)", () => {
  it("keeps a disabled action labelled with the muted text token", () => {
    render(
      <OpenWorkRegister
        query={{
          openItems: [item("postponed")],
          terminalItems: [],
          isLoading: false,
          error: null,
          retry: vi.fn(),
        }}
        actionsDisabled
        disabledReason="Reopen the report to plan this work."
        onOpen={vi.fn()}
      />,
    );
    expandRegister(1);
    const button = screen.getByRole("button", { name: /Replan deferred work/ });
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute("data-variant", "bare");
    expect(button.className).toContain("disabled:text-[var(--color-muted-foreground)]");
  });
});

describe("OpenWorkRegister disabled reason with terminal history only", () => {
  it("explains disabled reopen actions when no open items exist", () => {
    const base = item("paused");
    const terminal: OpenWorkRegisterItem = {
      ...base,
      action: { kind: "reopen", label: "Reopen in this report" },
    };
    render(
      <OpenWorkRegister
        query={{
          openItems: [],
          terminalItems: [terminal],
          isLoading: false,
          error: null,
          retry: vi.fn(),
        }}
        actionsDisabled
        disabledReason="Reopen the report to plan this work."
        onOpen={vi.fn()}
      />,
    );
    expect(screen.getByRole("status")).toHaveTextContent("Reopen the report to plan this work.");
  });

  it("folds terminal-only history into the single register disclosure line", () => {
    const base = item("paused");
    const terminal: OpenWorkRegisterItem = {
      ...base,
      action: { kind: "reopen", label: "Reopen in this report" },
    };
    const { container } = render(
      <OpenWorkRegister
        query={{
          openItems: [],
          terminalItems: [terminal],
          isLoading: false,
          error: null,
          retry: vi.fn(),
        }}
        actionsDisabled={false}
        disabledReason={null}
        onOpen={vi.fn()}
      />,
    );
    const disclosures = container.querySelectorAll("details");
    expect(disclosures).toHaveLength(1);
    // The same top-level disclosure as the open-work line, not a separate
    // bordered "history" block.
    expect(disclosures[0]).not.toHaveClass("border-t");
    expect(screen.getByText("Completed and cancelled work (1)")).toHaveClass(
      "text-[var(--color-foreground)]",
    );
    expect(disclosures[0]).not.toHaveAttribute("open");
    fireEvent.click(screen.getByText("Completed and cancelled work (1)"));
    expect(screen.getByRole("button", { name: /Reopen in this report/ })).toBeEnabled();
  });

  it("nests terminal history inside the open-work disclosure when both exist", () => {
    const base = item("paused");
    const terminal: OpenWorkRegisterItem = {
      ...base,
      key: "50000000-0000-4000-8000-000000000030",
      action: { kind: "reopen", label: "Reopen in this report" },
    };
    const { container } = render(
      <OpenWorkRegister
        query={{
          openItems: [item("postponed")],
          terminalItems: [terminal],
          isLoading: false,
          error: null,
          retry: vi.fn(),
        }}
        actionsDisabled={false}
        disabledReason={null}
        onOpen={vi.fn()}
      />,
    );
    const outer = container.querySelector("section > details");
    expect(outer).not.toBeNull();
    expect(outer?.querySelectorAll("details")).toHaveLength(1);
    expect(container.querySelectorAll("section > details")).toHaveLength(1);
  });
});

describe("OpenWorkRegister", () => {
  it("shows source provenance, pause/deferral reason, and explicit actions", () => {
    const onOpen = vi.fn<(item: OpenWorkRegisterItem) => void>();
    render(
      <OpenWorkRegister
        query={{
          openItems: [item("paused"), item("postponed")],
          terminalItems: [],
          isLoading: false,
          error: null,
          retry: vi.fn(),
        }}
        actionsDisabled={false}
        disabledReason={null}
        onOpen={onOpen}
      />,
    );
    expandRegister(2);

    // Each meta line carries its source with the period after it, each pair
    // travelling in its own span; read the whole line, not one text node.
    const metaLines = screen.getAllByText("· Published").map((node) => node.closest("p"));
    expect(metaLines).toHaveLength(2);
    for (const meta of metaLines) {
      expect(meta).not.toBeNull();
      expect(meta).toHaveTextContent(/· Published · Jul 6–12, 2026$/u);
    }
    expect(screen.getByText("Pause reason: Waiting for legal")).toBeVisible();
    expect(screen.getByText("Deferral reason was not recorded.")).toBeVisible();
    fireEvent.click(
      screen.getByRole("button", {
        name: "Resume paused work: Provider rollout, Jul 6–12, 2026",
      }),
    );
    expect(onOpen).toHaveBeenCalledTimes(1);
    expect(onOpen.mock.calls[0]?.[0].action.kind).toBe("resume");
    expect(
      screen.getByRole("button", {
        name: "Replan deferred work: Invoice review, Jul 6–12, 2026",
      }),
    ).toBeEnabled();
  });

  it("keeps terminal history collapsed and requires an explicit reopen action", () => {
    const cancelled = item("paused");
    const terminal: OpenWorkRegisterItem = {
      ...cancelled,
      action: { kind: "reopen", label: "Reopen in this report" },
      occurrence: {
        ...cancelled.occurrence,
        item: {
          ...cancelled.occurrence.item,
          resolution: {
            kind: "wont_do",
            eventId: "50000000-0000-4000-8000-000000000010",
            reason: "Contract ended",
            actorId: "50000000-0000-4000-8000-000000000011",
            actorName: "Test Lead",
            occurredAt: "2026-07-12T12:00:00.000Z",
            previousState: {
              type: "current",
              workflowStatus: "paused",
              pausedReason: "Waiting for legal",
              nextStepText: null,
              text: null,
            },
          },
        },
      },
    };
    render(
      <OpenWorkRegister
        query={{
          openItems: [],
          terminalItems: [terminal],
          isLoading: false,
          error: null,
          retry: vi.fn(),
        }}
        actionsDisabled={false}
        disabledReason={null}
        onOpen={vi.fn()}
      />,
    );

    expect(screen.getByText("Completed and cancelled work (1)")).toBeVisible();
    expect(
      screen.queryByRole("button", {
        name: "Reopen in this report: Provider rollout, Jul 6–12, 2026",
      }),
    ).not.toBeVisible();
    fireEvent.click(screen.getByText("Completed and cancelled work (1)"));
    expect(
      screen.getByRole("button", {
        name: "Reopen in this report: Provider rollout, Jul 6–12, 2026",
      }),
    ).toBeEnabled();
    expect(screen.getByText("Cancellation reason: Contract ended")).toBeVisible();
  });

  it("presents automatically paused work with its system reason and a resume action", () => {
    const paused = item("paused");
    const automatic: OpenWorkRegisterItem = {
      ...paused,
      key: "50000000-0000-4000-8000-000000000020",
      automaticPauseReason: "Not scheduled for the new week",
      action: { kind: "resume", label: "Resume paused work" },
      occurrence: {
        ...paused.occurrence,
        item: {
          ...paused.occurrence.item,
          stableId: "50000000-0000-4000-8000-000000000020",
          type: "current",
          workflowStatus: "planned",
          pausedReason: null,
        },
      },
    };
    const onOpen = vi.fn<(item: OpenWorkRegisterItem) => void>();
    render(
      <OpenWorkRegister
        query={{
          openItems: [automatic],
          terminalItems: [],
          isLoading: false,
          error: null,
          retry: vi.fn(),
        }}
        actionsDisabled={false}
        disabledReason={null}
        onOpen={onOpen}
      />,
    );
    expandRegister(1);

    const pausedMeta = screen.getByText("· Paused").closest("p");
    expect(pausedMeta).not.toBeNull();
    expect(pausedMeta).toHaveTextContent(/Paused · Published/u);
    expect(screen.getByText("Pause reason: Not scheduled for the new week")).toBeVisible();
    fireEvent.click(
      screen.getByRole("button", {
        name: "Resume paused work: Provider rollout, Jul 6–12, 2026",
      }),
    );
    expect(onOpen).toHaveBeenCalledTimes(1);
    expect(onOpen.mock.calls[0]?.[0].action.kind).toBe("resume");
    // The projected row does not relabel the stored status.
    expect(onOpen.mock.calls[0]?.[0].occurrence.item.workflowStatus).toBe("planned");
  });
});

describe("OpenWorkRegister item titles (R56)", () => {
  it("puts the period in the card title so identical texts stay distinguishable", () => {
    render(
      <OpenWorkRegister
        query={{
          openItems: [item("paused")],
          terminalItems: [],
          isLoading: false,
          error: null,
          retry: vi.fn(),
        }}
        actionsDisabled={false}
        disabledReason={null}
        onOpen={vi.fn()}
      />,
    );
    expandRegister(1);

    const title = screen.getByText(/Provider rollout/, { selector: "p" });
    expect(title).toHaveTextContent("Provider rollout · Jul 6–12, 2026");
  });

  it("glues each meta separator to the fact after it, so none dangles at a line edge", () => {
    render(
      <OpenWorkRegister
        query={{
          openItems: [item("paused")],
          terminalItems: [],
          isLoading: false,
          error: null,
          retry: vi.fn(),
        }}
        actionsDisabled={false}
        disabledReason={null}
        onOpen={vi.fn()}
      />,
    );
    expandRegister(1);

    const facts = screen.getAllByText(/^· /, { selector: "span" });
    expect(facts.length).toBeGreaterThan(0);
    for (const fact of facts) {
      expect(fact).toHaveClass("whitespace-nowrap");
    }
  });
});

it("keeps loading audible but suppresses a second stale retry under the page notice", () => {
  const retry = vi.fn();
  const query = {
    openItems: [],
    terminalItems: [],
    isLoading: true,
    error: null,
    stale: { updatedAt: Date.UTC(2026, 6, 9), retrying: false },
    retry,
  };
  const register = (
    <OpenWorkRegister
      query={query}
      actionsDisabled={false}
      disabledReason={null}
      onOpen={vi.fn()}
    />
  );
  const { rerender } = render(
    <PageStaleContext.Provider value>{register}</PageStaleContext.Provider>,
  );
  expect(screen.getByRole("status")).toHaveTextContent("Checking earlier work.");
  expect(screen.queryByTestId("stale-data-line")).toBeNull();
  expect(screen.queryByRole("button")).toBeNull();
  rerender(<PageStaleContext.Provider value={false}>{register}</PageStaleContext.Provider>);
  expect(screen.getByTestId("stale-data-line")).toBeVisible();
  fireEvent.click(screen.getByRole("button"));
  expect(retry).toHaveBeenCalledOnce();
});

it("keeps the open work register visible while the first history page is loading", () => {
  render(
    <OpenWorkRegister
      query={{ openItems: [], terminalItems: [], isLoading: true, error: null, retry: vi.fn() }}
      actionsDisabled={false}
      disabledReason={null}
      onOpen={vi.fn()}
    />,
  );
  expect(screen.getByRole("region", { name: "Open work from earlier periods" })).toHaveAttribute(
    "aria-busy",
    "true",
  );
  expect(screen.getByRole("status")).toHaveTextContent(
    "Checking earlier work. The list may be incomplete.",
  );
});
