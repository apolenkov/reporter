"use client";

import { createContext, type JSX, type ReactNode, useContext, useEffect, useState } from "react";

import { SessionContext } from "../../../../../shared/lib/auth/session-provider";
import type { SubmissionFilter } from "../../../../review";
import { readPosition, rememberPosition } from "./reader-storage";

export const ReaderReport = createContext<string | null>(null);

function useReaderReport(reportId: string | undefined, viewerSurface: boolean): string | null {
  const user = useContext(SessionContext)?.user;
  if (!reportId || !user || !(viewerSurface || user.role === "viewer")) return null;
  // Client navigation keeps this document. A fresh sign-in starts another one in the same tab.
  return `weeklyreport:reader:${performance.timeOrigin}:${encodeURIComponent(user.id)}:${encodeURIComponent(reportId)}`;
}

// A draft row has no panel to reopen until the reader's filter includes drafts.
export function useReaderFilter(
  reportId: string | undefined,
  viewerSurface: boolean,
): {
  readonly submissionFilter: SubmissionFilter;
  readonly setSubmissionFilter: (value: SubmissionFilter) => void;
} {
  const report = useReaderReport(reportId, viewerSurface);
  const key = report && `${report}:filter`;
  const initial = (): SubmissionFilter => (readPosition(key) === "all" ? "all" : "submitted");
  const [choice, setChoice] = useState(() => ({ key, value: initial() }));
  if (choice.key !== key) setChoice({ key, value: initial() });
  const setSubmissionFilter = (value: SubmissionFilter) => {
    if (choice.value === value) return;
    rememberPosition(key, value);
    setChoice({ key, value });
  };
  return { submissionFilter: choice.value, setSubmissionFilter };
}

function useReaderScroll(report: string | null) {
  useEffect(() => {
    if (!report) return;
    const key = `${report}:scroll`;
    const top = Number(readPosition(key));
    // Back can restore the header's offset after React mounts the report.
    const frame = requestAnimationFrame(() => {
      if (!window.location.hash && Number.isFinite(top) && top > 0) window.scrollTo(0, top);
    });
    // Reaching the header for History scrolls to zero. Only a report interaction
    // at the top makes that the new reading position.
    const main = document.getElementById("main-content");
    const save = () => {
      if (window.scrollY > 0) rememberPosition(key, String(window.scrollY));
    };
    const reset = () => {
      if (window.scrollY === 0) rememberPosition(key, "0");
    };
    window.addEventListener("scroll", save, { passive: true });
    main?.addEventListener("click", reset);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", save);
      main?.removeEventListener("click", reset);
    };
  }, [report]);
}

interface ReaderMemoryProps {
  readonly id: string;
  readonly audience: "viewer" | "head" | undefined;
  readonly children: ReactNode;
}

export function ReaderMemory({ id, audience, children }: ReaderMemoryProps): JSX.Element {
  const memory = useReaderReport(id, audience === "viewer");
  useReaderScroll(memory);
  return (
    <ReaderReport.Provider value={memory} key={memory}>
      {children}
    </ReaderReport.Provider>
  );
}
