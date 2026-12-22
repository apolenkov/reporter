import { notFound } from "next/navigation";
import type { JSX } from "react";

import { ProductFeedbackPage } from "../../../features/product-feedback";
import { webEnv } from "../../../shared/lib/runtime/web-env";
import { pageMetadata } from "../../../shared/server/organization/page-metadata";

export const generateMetadata = pageMetadata("feedback");

export default function FeedbackPage(): JSX.Element {
  if (!webEnv.productFeedback()) notFound();
  return <ProductFeedbackPage />;
}
