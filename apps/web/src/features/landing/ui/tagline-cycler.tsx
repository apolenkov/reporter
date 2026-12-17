"use client";

import { type JSX, useEffect, useRef, useState } from "react";

import { useTranslations } from "../../../i18n/provider";
import { LANDING_TAGLINES } from "./landing-page.constants";

const TAGLINE_KEYS = [
  "landing.taglines.pulse",
  "landing.taglines.signal",
  "landing.taglines.effortless",
  "landing.taglines.oneView",
  "landing.taglines.progress",
] as const;

// Timing policy for the tagline rotation — exported so tests drive the
// cycler through the same constants the component uses.
export const TAGLINE_VISIBLE_MS = 3000;
export const TAGLINE_FADE_MS = 250;

// Smallest all-ones mask that covers every phrase index.
const INDEX_MASK = 2 ** Math.ceil(Math.log2(LANDING_TAGLINES.length)) - 1;

function randomIndex(): number {
  const draw = new Uint8Array(1);
  // Redraw values past the last phrase so every phrase has equal probability.
  for (;;) {
    const [value = 0] = crypto.getRandomValues(draw);
    const index = value & INDEX_MASK;
    if (index < LANDING_TAGLINES.length) return index;
  }
}

const nextTaglineIndex = (i: number): number => (i + 1 === LANDING_TAGLINES.length ? 0 : i + 1);

// setTimeout chain instead of setInterval: each tick re-arms itself, so at
// any instant exactly one timer is live and cleanup is a single clearTimeout.
function CyclingTagline() {
  const t = useTranslations("site");
  const [index, setIndex] = useState<number>(randomIndex);
  const [visible, setVisible] = useState(true);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    function cycle() {
      setVisible(false);
      timerRef.current = setTimeout(() => {
        setIndex(nextTaglineIndex);
        setVisible(true);
        timerRef.current = setTimeout(cycle, TAGLINE_VISIBLE_MS);
      }, TAGLINE_FADE_MS);
    }

    timerRef.current = setTimeout(cycle, TAGLINE_VISIBLE_MS);

    return () => {
      if (timerRef.current !== null) clearTimeout(timerRef.current);
    };
  }, []);

  const taglineKey = TAGLINE_KEYS[index];
  const taglineText = taglineKey === undefined ? LANDING_TAGLINES[index] : t(taglineKey);

  return (
    <p
      className="pulse-tagline"
      data-visible={visible}
      style={{
        transitionDuration: `${TAGLINE_FADE_MS}ms`,
      }}
      suppressHydrationWarning
    >
      {taglineText}
    </p>
  );
}

// Spec landing-page-hero, "Tagline array is empty": a misconfigured empty
// array must omit the tagline element entirely, not render an empty <p>.
export function TaglineCycler(): JSX.Element | null {
  if (LANDING_TAGLINES.length === 0) return null;
  return <CyclingTagline />;
}
