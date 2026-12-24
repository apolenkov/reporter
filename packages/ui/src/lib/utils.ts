import { type ClassValue, clsx } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

// Without this, a named theme step looks like a text color and drops the real one,
// and a caller cannot replace the pill radius.
const twMerge = extendTailwindMerge({
  extend: { theme: { text: ["compact", "scene-note"], radius: ["pill"] } },
});

/** Merges class names with last-conflicting Tailwind utility precedence. */
export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}
