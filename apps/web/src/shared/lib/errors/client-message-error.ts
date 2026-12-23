// Errors whose text was already localized by client validation or a write
// port. Their message is shown as-is instead of being replaced as an unknown
// server refusal.
const LOCALIZED_ERROR_NAMES = new Set(["LocalizedUiError", "LeadFormWriteError"]);

export function hasLocalizedErrorMessage(error: unknown): boolean {
  return error instanceof Error && LOCALIZED_ERROR_NAMES.has(error.name);
}

export function localizedUiError(message: string): Error {
  const error = new Error(message);
  error.name = "LocalizedUiError";
  return error;
}
