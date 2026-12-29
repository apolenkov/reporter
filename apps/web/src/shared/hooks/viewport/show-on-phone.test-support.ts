import { vi } from "vitest";

const PHONE_QUERY = "screen and (width < 48rem)";

/** Answers media queries as a phone does: narrow, touched and without motion settings. */
export function showOnPhone(): void {
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: query === PHONE_QUERY || query.includes("pointer: coarse"),
    media: query,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
}
