import { type JSX, useState } from "react";

import { useTranslations } from "../../../../../../../i18n/provider";
import { copyToClipboard } from "../../../../../../../shared/lib/runtime/clipboard";
import { PageState } from "../../../../../../../shared/ui/feedback/page-state/page-state";
import { REPORTS_ROUTE } from "../../../../../../../shared/ui/navigation/nav-links/nav-links";

/** A week without assignments offers the request to an administrator and secondary history. */
export function UnassignedWeekState(): JSX.Element {
  const t = useTranslations("leadHeader");
  const overview = useTranslations("leadOverview");
  const [feedback, setFeedback] = useState<"copied" | "failed" | undefined>();
  const request = overview("ov.requestText");
  async function copyRequest(): Promise<void> {
    setFeedback((await copyToClipboard(request)) ? "copied" : "failed");
  }
  const copied = feedback === "copied" ? overview("ov.requestCopied") : undefined;
  const failed =
    feedback === "failed" ? `${overview("ov.requestCopyFailed")} ${request}` : undefined;
  return (
    <PageState
      title={overview("ov.na")}
      titleAs="h1"
      description={overview("ov.requestHint")}
      links={[{ href: REPORTS_ROUTE, label: t("page.history") }]}
      action={{
        label: overview("ov.copyRequest"),
        onAction: () => void copyRequest(),
        status: copied ?? failed,
      }}
    />
  );
}
