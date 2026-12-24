export const FEEDBACK_LIST_HEADING_ID = "feedback-list-heading";

export function detailsToggleId(feedbackId: string): string {
  return `feedback-details-toggle-${feedbackId}`;
}

// The record rendered after `id`, otherwise the one before it.
export function adjacentRecordId(
  items: readonly { readonly id: string }[],
  id: string,
): string | undefined {
  const index = items.findIndex((item) => item.id === id);
  if (index === -1) return undefined;
  return (items[index + 1] ?? items[index - 1])?.id;
}

function firstDetailsToggle(candidateIds: readonly (string | undefined)[]): HTMLElement | null {
  for (const id of candidateIds) {
    const target = id === undefined ? null : document.getElementById(detailsToggleId(id));
    if (target !== null) return target;
  }
  return null;
}

// A dismissed or deleted record removes the control that opened its workflow,
// so the opener cannot take focus back. After the list re-renders, focus the
// first surviving `Details` button in priority order, else the list heading.
export function focusAfterRemoval(candidateIds: readonly (string | undefined)[]): void {
  requestAnimationFrame(() => {
    const toggle = firstDetailsToggle(candidateIds);
    (toggle ?? document.getElementById(FEEDBACK_LIST_HEADING_ID))?.focus();
  });
}
