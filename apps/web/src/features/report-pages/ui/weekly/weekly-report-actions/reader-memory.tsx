import { createContext, type JSX, type ReactNode, useContext } from "react";

import { SessionContext } from "../../../../../shared/lib/auth/session-provider";
import { useReaderScroll } from "./use-reader-scroll";

export const ReaderReport = createContext<string | null>(null);

function useReaderReport(reportId: string, viewerSurface: boolean): string | null {
  const user = useContext(SessionContext)?.user;
  if (!user || !(viewerSurface || user.role === "viewer")) return null;
  return `weeklyreport:reader:${encodeURIComponent(user.id)}:${encodeURIComponent(reportId)}`;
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
