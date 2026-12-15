"use client";

import { type JSX, useEffect, useRef, useState } from "react";

import { LANDING_TAGLINES } from "./landing-page.constants";

// Timing policy for the tagline rotation — exported so tests drive the
// cycler through the same constants the component uses.
export const TAGLINE_VISIBLE_MS = 3000;
export const TAGLINE_FADE_MS = 250;

const UINT32_RANGE = 0x1_00_00_00_00;

function randomIndex(): number {
  const bucketSize = Math.floor(UINT32_RANGE / LANDING_TAGLINES.length);
  const draw = new Uint32Array(1);
  // Reject the incomplete last bucket so every phrase has equal probability.
  for (;;) {
    const [value = 0] = crypto.getRandomValues(draw);
    const index = Math.floor(value / bucketSize);
    if (index < LANDING_TAGLINES.length) return index;
  }
}

const nextTaglineIndex = (i: number): number => (i + 1 === LANDING_TAGLINES.length ? 0 : i + 1);

// setTimeout chain instead of setInterval: each tick re-arms itself, so at
// any instant exactly one timer is live and cleanup is a single clearTimeout.
function CyclingTagline() {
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

  return (
    <p
      className="pulse-tagline"
      data-visible={visible}
      style={{
        transitionDuration: `${TAGLINE_FADE_MS}ms`,
      }}
      suppressHydrationWarning
    >
      {LANDING_TAGLINES[index]}
    </p>
  );
}

// Spec landing-page-hero, "Tagline array is empty": a misconfigured empty
// array must omit the tagline element entirely, not render an empty <p>.
export function TaglineCycler(): JSX.Element | null {
  if (LANDING_TAGLINES.length === 0) return null;
  return <CyclingTagline />;
}
