// The crash screen's own words, bundled with it: a failed dictionary load is one of the things it has to report.
// Both languages ship with every page, so this file holds these three lines and nothing else.
import type { AppLocale } from "../config";
import en from "../messages/en/crash.json";
import ru from "../messages/ru/crash.json";

export interface CrashCopy {
  readonly title: string;
  readonly description: string;
  readonly tryAgain: string;
}

export const crashCopy: Readonly<Record<AppLocale, CrashCopy>> = { ru, en };
