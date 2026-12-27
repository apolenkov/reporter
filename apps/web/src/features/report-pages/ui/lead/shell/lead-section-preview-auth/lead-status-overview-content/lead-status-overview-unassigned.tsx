import { Button } from "@weeklyreport/ui/components/ui/button";
import Link from "next/link";
import { type JSX, useState } from "react";

import { useTranslations } from "../../../../../../../i18n/provider";
import { copyToClipboard } from "../../../../../../../shared/lib/runtime/clipboard";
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
  return (
    <div className="mx-auto flex w-full max-w-md flex-col items-center gap-3 px-4 py-16 text-center">
      <h1 className="text-2xl font-semibold tracking-tight text-foreground">{overview("ov.na")}</h1>
      <p className="text-sm text-muted-foreground">{overview("ov.requestHint")}</p>
      <div className="mt-3 flex flex-wrap justify-center gap-3">
        <Button type="button" size="touch" onClick={() => void copyRequest()}>
          {overview("ov.copyRequest")}
        </Button>
        <Button asChild size="touch" variant="outline">
          <Link href={REPORTS_ROUTE}>{t("page.history")}</Link>
        </Button>
      </div>
      <p role="status" className="text-sm text-muted-foreground">
        {feedback === "copied" ? overview("ov.requestCopied") : null}
        {feedback === "failed" ? `${overview("ov.requestCopyFailed")} ${request}` : null}
      </p>
    </div>
  );
}
