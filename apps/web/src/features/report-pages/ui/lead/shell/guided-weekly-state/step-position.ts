interface StepAnchor {
  readonly card: string;
  readonly row: string;
  readonly top: number;
}

export interface StepPosition {
  readonly page: number;
  readonly port: number;
  readonly anchor?: StepAnchor | undefined;
}

const PORT = ".lead-completion-scrollport";
const TITLES = '[data-overview-focus^="title:"]';

function visibleAnchor(row: HTMLElement, start: number): StepAnchor | undefined {
  const rect = row.getBoundingClientRect();
  if (rect.bottom <= start || rect.top >= window.innerHeight) return undefined;
  const card = row.closest("article");
  if (!card?.id || !row.dataset.overviewFocus) return undefined;
  return { card: card.id, row: row.dataset.overviewFocus, top: rect.top };
}

function firstVisibleRow(port: HTMLElement | null): StepAnchor | undefined {
  const start = Math.max(0, port?.getBoundingClientRect().top ?? 0);
  for (const row of (port ?? document).querySelectorAll<HTMLElement>(TITLES)) {
    const anchor = visibleAnchor(row, start);
    if (anchor) return anchor;
  }
  return undefined;
}

export function readStepPosition(): StepPosition {
  const port = document.querySelector<HTMLElement>(PORT);
  return {
    page: document.documentElement.scrollTop,
    port: port?.scrollTop ?? 0,
    anchor: firstVisibleRow(port),
  };
}

function rowOffset(anchor: StepAnchor): number {
  const card = document.getElementById(anchor.card);
  if (!card) return 0;
  const row = Array.from(card.querySelectorAll<HTMLElement>(TITLES)).find(
    (node) => node.dataset.overviewFocus === anchor.row,
  );
  const target = row?.closest("[inert]") ? card : (row ?? card);
  return target.getBoundingClientRect().top - anchor.top;
}

export function restoreStepPosition(position?: StepPosition): void {
  const port = document.querySelector<HTMLElement>(PORT);
  const page = document.documentElement;
  if (port) port.scrollTop = position?.port ?? 0;
  page.scrollTop = position?.page ?? 0;
  const scrollArea = port?.scrollTop ? port : page;
  if (position?.anchor) scrollArea.scrollTop += rowOffset(position.anchor);
}
