"use client";

import { createContext, type JSX, type ReactNode, useContext, useState } from "react";

import { SessionContext } from "../../../../../shared/lib/auth/session-provider";
import type { SubmissionFilter } from "../../../../review";
import { readPosition, rememberPosition } from "./reader-storage";

export const ReaderReport = createContext<string | null>(null);

function useReaderReport(reportId: string | undefined, viewerSurface: boolean): string | null {
  const user = useContext(SessionContext)?.user;
  if (!reportId || !user || !(viewerSurface || user.role === "viewer")) return null;
  return `weeklyreport:reader:${encodeURIComponent(user.id)}:${encodeURIComponent(reportId)}`;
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

interface ReaderMemoryProps {
  readonly id: string;
  readonly audience: "viewer" | "head" | undefined;
  readonly children: ReactNode;
}

export function ReaderMemory({ id, audience, children }: ReaderMemoryProps): JSX.Element {
  const memory = useReaderReport(id, audience === "viewer");
  return (
    <ReaderReport.Provider value={memory} key={memory}>
      {children}
    </ReaderReport.Provider>
  );
}
