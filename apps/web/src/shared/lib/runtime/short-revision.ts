const SHORT_REVISION_LENGTH = 8;

/** Only a revision may reach a version label, never an arbitrary build argument. */
export function shortRevision(value: string | undefined): string | undefined {
  return value && /^(?:[a-f\d]{40}|[a-f\d]{64})$/iu.test(value)
    ? value.slice(0, SHORT_REVISION_LENGTH).toLowerCase()
    : undefined;
}
