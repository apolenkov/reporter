"use client";

import { type RefObject, useLayoutEffect, useRef, useState } from "react";

export function useTableOverflow(): {
  readonly ref: RefObject<HTMLDivElement | null>;
  readonly overflow: boolean | undefined;
} {
  const ref = useRef<HTMLDivElement>(null);
  const [overflow, setOverflow] = useState<boolean | undefined>();
  useLayoutEffect(() => {
    const region = ref.current;
    if (region === null) return;
    const measure = () => {
      if (region.clientWidth > 0) setOverflow(region.scrollWidth > region.clientWidth);
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(region);
    if (region.firstElementChild) observer.observe(region.firstElementChild);
    return () => {
      observer.disconnect();
    };
  }, []);
  return { ref, overflow };
}
