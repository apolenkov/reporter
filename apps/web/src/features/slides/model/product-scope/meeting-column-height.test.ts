import { describe, expect, it, vi } from "vitest";

import { productsOf } from "./meeting-slide.fixtures";
import { layoutMeetingSlides } from "./meeting-slide-layout";
import * as scene from "./slide-text-height";

vi.mock("./slide-text-height", async (importOriginal) => {
  const actual = await importOriginal<typeof scene>();
  return { ...actual, textLines: vi.fn(actual.textLines) };
});

const measurements = (count: number): number => {
  const products = productsOf({
    risks: Array.from({ length: count }, (_, index) => [
      "lipov",
      `${String(index)} риск поставки`,
      "сдвиг срока",
    ]),
  });
  vi.mocked(scene.textLines).mockClear();
  layoutMeetingSlides(products);
  return vi.mocked(scene.textLines).mock.calls.length;
};

describe("entryHeight", () => {
  it("measures each record a bounded number of times, however long the list", () => {
    const few = measurements(30);

    expect(measurements(120)).toBeLessThanOrEqual(few * 4.5);
  });
});
