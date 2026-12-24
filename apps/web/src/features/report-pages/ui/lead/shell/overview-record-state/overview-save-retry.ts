import type { AppLocale } from "../../../../../../i18n/config";
import { createTranslatorFor } from "../../../../../../i18n/translate";
import type { LeadFormEditorHandle } from "../use-lead-form-data/use-lead-form-editor";

type ReadyEditor = Extract<LeadFormEditorHandle, { status: "ready" }>;

interface RetryContext {
  readonly setError: (error: string | null) => void;
}

interface RetryRequest {
  readonly token: string;
  readonly locale?: AppLocale;
}

// After a possibly delivered write only the identical immutable request may be
// sent again, at its original version and identities; later typing stays in
// the composer and is saved by a separate, later Save.
export function retryOriginalSave(
  context: RetryContext,
  editor: ReadyEditor,
  { token, locale = "en" }: RetryRequest,
): void {
  const recovery = editor.draft.saveRecovery;
  const retried =
    recovery?.phase === "ambiguous" &&
    recovery.token === token &&
    editor.draft.retrySameAttempt?.(token) === true;
  context.setError(
    retried ? null : createTranslatorFor(locale, "leadErrors")("overview.originalSaveNotConfirmed"),
  );
}
