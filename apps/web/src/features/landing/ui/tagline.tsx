"use client";

import { type JSX, useState } from "react";

import { useTranslations } from "../../../i18n/provider";
import { LANDING_TAGLINE_KEYS } from "./landing-page.constants";

// Smallest all-ones mask that covers every phrase index.
const INDEX_MASK = 2 ** Math.ceil(Math.log2(LANDING_TAGLINE_KEYS.length)) - 1;

function randomIndex(): number {
  const draw = new Uint8Array(1);
  // Redraw values past the last phrase so every phrase has equal probability.
  for (;;) {
    const [value = 0] = crypto.getRandomValues(draw);
    const index = value & INDEX_MASK;
    if (index < LANDING_TAGLINE_KEYS.length) return index;
  }
}

function RandomTagline() {
  const t = useTranslations("site");
  const [index] = useState<number>(randomIndex);
  const taglineKey = LANDING_TAGLINE_KEYS[index];

  return (
    <p className="pulse-tagline" suppressHydrationWarning>
      {taglineKey === undefined ? "" : t(taglineKey)}
    </p>
  );
}

/**
 * One phrase per page load: text that changes by itself needs a pause control (WCAG 2.2.2).
 * A misconfigured empty list omits the element instead of rendering an empty one.
 */
export function Tagline(): JSX.Element | null {
  if ((LANDING_TAGLINE_KEYS.length as number) === 0) return null;
  return <RandomTagline />;
}
