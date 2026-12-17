import { createTranslatorFor } from "../../../i18n/translate";

// Item progress is distinct from canonical Product and Activity health.
export const PAUSED_PROGRESS = {
  label: createTranslatorFor("en", "common")("progress.paused"),
  foreground: "--color-muted-foreground",
  className: "text-[var(--color-muted-foreground)]",
} as const;
