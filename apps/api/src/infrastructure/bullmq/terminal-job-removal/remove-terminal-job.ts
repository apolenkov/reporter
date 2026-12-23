export async function removeTerminalJob(existing: {
  readonly getState: () => Promise<string>;
  readonly remove: () => Promise<void>;
}): Promise<boolean> {
  try {
    await existing.remove();
  } catch (error) {
    // Another enqueue may have replaced this id before a worker locked it.
    if ((await existing.getState()) === "active") return false;
    throw error;
  }
  return true;
}
