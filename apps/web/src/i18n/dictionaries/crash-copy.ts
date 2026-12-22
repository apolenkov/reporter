// The crash screen's own words, bundled with it: a failed dictionary load is one of the things it has to report.
import type { AppLocale } from "../config";
import en from "../messages/en/errors.json";
import ru from "../messages/ru/errors.json";

export interface CrashCopy {
  readonly title: string;
  readonly description: string;
  readonly tryAgain: string;
}

export const crashCopy: Readonly<Record<AppLocale, CrashCopy>> = { ru, en };
