"use client";

import dynamic from "next/dynamic";
import type { JSX } from "react";

import { useSession } from "../../../../shared/lib/auth/session-provider";
import { webEnv } from "../../../../shared/lib/runtime/web-env";

const ProductFeedbackWidget = dynamic(
  () => import("./product-feedback-widget").then((module) => module.ProductFeedbackWidget),
  { ssr: false, loading: () => null },
);

export function LazyProductFeedbackWidget(): JSX.Element | null {
  const { user } = useSession();
  if (!webEnv.productFeedback() || user === null) return null;
  return <ProductFeedbackWidget />;
}
