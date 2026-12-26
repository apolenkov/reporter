"use client";

import dynamic from "next/dynamic";
import type { JSX } from "react";

import { useSession } from "../../../../shared/lib/auth/session-provider";
import { webEnv } from "../../../../shared/lib/runtime/web-env";

// Exclude the entire delivery client, including its API path, from production.
const ProductFeedbackWidget =
  process.env.NODE_ENV === "production"
    ? () => null
    : dynamic(
        () => import("./product-feedback-widget").then((module) => module.ProductFeedbackWidget),
        { ssr: false, loading: () => null },
      );

export function LazyProductFeedbackWidget(): JSX.Element | null {
  const { user } = useSession();
  if (!webEnv.productFeedback() || user === null) return null;
  return <ProductFeedbackWidget />;
}
