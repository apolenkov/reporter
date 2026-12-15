"use client";

import type { JSX } from "react";

import { ErrorRecoveryContent } from "./error-recovery-content";

export default function ErrorBoundary({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}): JSX.Element {
  return <ErrorRecoveryContent error={error} reset={reset} />;
}
