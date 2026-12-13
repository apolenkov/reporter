import type { Product } from "../../report-sections";

// ---- Unit: getProductCardStyle (health-only, always solid) ----
export const BASE_PRODUCT: Product = {
  id: "p1",
  name: "Product Alpha",
  overallStatus: "on-track",
  stages: [
    {
      stageName: "Design",
      status: "on-track",
      ownership: "mine",
      assignee: "me",
    },
    { stageName: "Dev", status: "on-track", ownership: "mine", assignee: "me" },
  ],
};

export const PRODUCT_WITH_UNFILLED_OWN_STAGE: Product = {
  ...BASE_PRODUCT,
  stages: [
    { stageName: "Design", status: "empty", ownership: "mine", assignee: "me" },
    { stageName: "Dev", status: "on-track", ownership: "mine", assignee: "me" },
  ],
};

export const PRODUCT_WITH_ALL_FILLED: Product = {
  ...BASE_PRODUCT,
  stages: [
    {
      stageName: "Design",
      status: "on-track",
      ownership: "mine",
      assignee: "me",
    },
    { stageName: "Dev", status: "blocked", ownership: "mine", assignee: "me" },
  ],
};

export const PRODUCT_UNFILLED_BUT_NOT_MINE: Product = {
  ...BASE_PRODUCT,
  stages: [
    {
      stageName: "Design",
      status: "empty",
      ownership: "locked",
      assignee: null,
    },
    { stageName: "Dev", status: "on-track", ownership: "mine", assignee: "me" },
  ],
};

export function getFirstCardStyle(container: HTMLElement): string {
  const card = container.querySelector(".rounded-xl");
  return (card as HTMLElement | null)?.getAttribute("style") ?? "";
}

export function getCompletenessPill(
  container: HTMLElement,
): HTMLElement | null {
  return container.querySelector("[data-complete]");
}

export const GREEN_HEALTH_COMPLETE: Product = {
  ...BASE_PRODUCT,
  stages: [
    {
      stageName: "Design",
      status: "on-track",
      ownership: "mine",
      assignee: "me",
    },
    {
      stageName: "Dev",
      status: "on-track",
      ownership: "mine",
      assignee: "me",
    },
  ],
};

// ---- Health vs completeness are INDEPENDENT (all four quadrants) ----
export const RED_HEALTH_COMPLETE: Product = {
  ...BASE_PRODUCT,
  stages: [
    {
      stageName: "Design",
      status: "on-track",
      ownership: "mine",
      assignee: "me",
    },
    { stageName: "Dev", status: "blocked", ownership: "mine", assignee: "me" },
  ],
};

export const GREEN_HEALTH_INCOMPLETE: Product = {
  ...BASE_PRODUCT,
  stages: [
    { stageName: "Design", status: "empty", ownership: "mine", assignee: "me" },
    {
      stageName: "Dev",
      status: "on-track",
      ownership: "mine",
      assignee: "me",
    },
  ],
};

export const RED_HEALTH_INCOMPLETE: Product = {
  ...BASE_PRODUCT,
  stages: [
    { stageName: "Design", status: "empty", ownership: "mine", assignee: "me" },
    { stageName: "Dev", status: "blocked", ownership: "mine", assignee: "me" },
  ],
};

// ---- Responsive pipeline structural contract ----
// jsdom has no layout engine; these tests pin the structural contract only:
// phone and tablet viewports use compact grids, while lg+ renders
// one non-wrapping arrow-connected sequence without changing semantic order.
export function getStageRows(container: HTMLElement): HTMLElement[] {
  return Array.from(
    container.querySelectorAll<HTMLElement>('[data-testid="sdlc-stage-row"]'),
  );
}

export function getStageConnectors(container: HTMLElement): HTMLElement[] {
  return Array.from(
    container.querySelectorAll<HTMLElement>(
      '[data-testid="sdlc-stage-connector"]',
    ),
  );
}
