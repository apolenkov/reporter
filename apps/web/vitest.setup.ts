import "@testing-library/jest-dom/vitest";
// Both dictionaries are registered up front, so tests render synchronously.
import "./src/i18n/messages";

import { cleanup, configure } from "@testing-library/react";
import { afterEach } from "vitest";

// Radix UI primitives open a Popper layer that calls ResizeObserver and
// pointer-capture/scroll APIs jsdom omits.
// Install the ResizeObserver stub only when absent, and guard Element-dependent
// stubs because this setup can also load in tests without a DOM.
const noop = (): void => undefined;

// A plain function, not an arrow: consumers call `new ResizeObserver(...)`, and
// the returned object becomes the inert instance.
function resizeObserverStub() {
  return { observe: noop, unobserve: noop, disconnect: noop };
}
const globalForStubs = globalThis as unknown as {
  ResizeObserver?: unknown;
  Element?: { prototype: Record<string, unknown> };
};
globalForStubs.ResizeObserver ??= resizeObserverStub;

if (globalForStubs.Element) {
  const elementProto = globalForStubs.Element.prototype;
  elementProto.hasPointerCapture = () => false;
  elementProto.releasePointerCapture = noop;
  elementProto.setPointerCapture = noop;
  elementProto.scrollIntoView = noop;
}

// The 1 s default for findBy*/waitFor is too tight for heavy trees while the
// whole suite runs in parallel workers.
configure({ asyncUtilTimeout: 5000 });

afterEach(() => {
  cleanup();
});
