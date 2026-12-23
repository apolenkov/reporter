// One short-lived permission shared by every beforeunload guard on the page:
// after the reader confirms "Leave without saving", neither the open editor,
// the retained overview input nor autosave may ask the browser again.
const LEAVE_APPROVAL_TTL_MS = 500;

const state: {
  approved: boolean;
  resetTimer: ReturnType<typeof setTimeout> | undefined;
} = { approved: false, resetTimer: undefined };

function clearResetTimer(): void {
  if (state.resetTimer !== undefined) {
    clearTimeout(state.resetTimer);
    state.resetTimer = undefined;
  }
}

export function isLeaveApproved(): boolean {
  return state.approved;
}

export function resetLeaveApproval(): void {
  state.approved = false;
  clearResetTimer();
}

/** A client-side navigation does not unload the document, so allow it only while it runs. */
export function runApprovedClientNavigation(navigate: () => void): void {
  clearResetTimer();
  state.approved = true;
  try {
    navigate();
  } finally {
    resetLeaveApproval();
  }
}

/** A document navigation fires beforeunload after this call; clear the permission if it never comes. */
export function runApprovedDocumentNavigation(navigate: () => void): void {
  clearResetTimer();
  state.approved = true;
  try {
    navigate();
  } catch (error) {
    resetLeaveApproval();
    throw error;
  }
  state.resetTimer = setTimeout(resetLeaveApproval, LEAVE_APPROVAL_TTL_MS);
}
