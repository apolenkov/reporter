import { createTranslatorFor } from "../../../i18n/translate";

const en = createTranslatorFor("en", "site");

// Taglines for the landing hero cycler.
// All phrases are cadence-neutral (no "weekly") — see tagline-cycler.tsx.
export const LANDING_TAGLINES: readonly string[] = [
  en("landing.taglines.pulse"),
  en("landing.taglines.signal"),
  en("landing.taglines.effortless"),
  en("landing.taglines.oneView"),
  en("landing.taglines.progress"),
];
