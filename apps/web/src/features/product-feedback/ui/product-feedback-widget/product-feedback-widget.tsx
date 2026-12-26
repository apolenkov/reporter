"use client";

import { Alert, AlertDescription, AlertTitle } from "@weeklyreport/ui/components/ui/alert";
import { Button } from "@weeklyreport/ui/components/ui/button";
import dynamic from "next/dynamic";
import { usePathname, useSearchParams } from "next/navigation";
import { type JSX, useEffect, useState } from "react";

import { useTranslations } from "../../../../i18n/provider";
import { useSession } from "../../../../shared/lib/auth/session-provider";
import { getScalarSearchParam } from "../../../../shared/lib/navigation/scalar-search-param";
import { webEnv } from "../../../../shared/lib/runtime/web-env";
import { AGENTATION_ENDPOINT } from "../agentation-delivery-confirmation";
import { useAgentationDeliveryStatus } from "./use-agentation-delivery-status";

// The inlined NODE_ENV check makes the bundler drop the import, so the
// development toolbar never ships in a production build.
const Agentation = dynamic(
  () =>
    process.env.NODE_ENV === "production"
      ? Promise.resolve(() => null)
      : import("agentation").then((module) => module.Agentation),
  { ssr: false },
);

type Delivery = ReturnType<typeof useAgentationDeliveryStatus>;

function UnconfirmedAlert({ delivery }: { readonly delivery: Delivery }) {
  const t = useTranslations("headFeedback");
  const tc = useTranslations("common");
  if (!delivery.unconfirmed) return null;
  return (
    <Alert
      className="fixed right-6 bottom-24 z-[2147483646] w-[min(24rem,calc(100vw-3rem))] shadow-lg"
      variant="destructive"
    >
      <AlertTitle>{t("widget.unknownTitle")}</AlertTitle>
      <AlertDescription>
        <p>{t("widget.unknownBody")}</p>
        <Button
          disabled={!delivery.canRetry}
          busy={delivery.retrying}
          pendingLabel={t("widget.checking")}
          size="sm"
          variant="outline"
          onClick={delivery.retry}
        >
          {tc("actions.retry")}
        </Button>
      </AlertDescription>
    </Alert>
  );
}

// A cached page can retain a disconnected native stream and stale markers.
function useRestoreRevision(): number {
  const [restoreRevision, setRestoreRevision] = useState(0);
  useEffect(() => {
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) setRestoreRevision((revision) => revision + 1);
    };
    window.addEventListener("pageshow", onPageShow);
    return () => {
      window.removeEventListener("pageshow", onPageShow);
    };
  }, []);
  return restoreRevision;
}

// Delivery is tracked per author, page and annotation session.
function useScopedDelivery(authorUserId: string | null) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const sessionId = getScalarSearchParam(searchParams, "agentationSession");
  const deliveryScopeKey = `${authorUserId ?? "anonymous"}:${pathname}:${sessionId ?? "new"}`;
  const delivery = useAgentationDeliveryStatus({
    authorUserId,
    initialSessionId: sessionId,
    scopeKey: deliveryScopeKey,
  });
  return { sessionId, deliveryScopeKey, delivery };
}

export function ProductFeedbackWidget(): JSX.Element | null {
  const { user } = useSession();
  const enabled = webEnv.productFeedback();
  const { sessionId, deliveryScopeKey, delivery } = useScopedDelivery(user?.id ?? null);
  const nativeSessionId = delivery.retrySessionId ?? sessionId;
  const restoreRevision = useRestoreRevision();

  if (process.env.NODE_ENV === "production" || !enabled || user === null) return null;

  return (
    <>
      <Agentation
        copyToClipboard
        endpoint={AGENTATION_ENDPOINT}
        key={`${deliveryScopeKey}:${restoreRevision}:${delivery.retryRevision}`}
        onAnnotationAdd={delivery.onAnnotationAdd}
        onAnnotationDelete={delivery.onAnnotationDelete}
        onAnnotationsClear={delivery.onAnnotationsClear}
        onSessionCreated={(createdSessionId) => {
          delivery.onSessionCreated(createdSessionId, delivery.retryRevision);
        }}
        {...(nativeSessionId ? { sessionId: nativeSessionId } : {})}
      />
      <UnconfirmedAlert delivery={delivery} />
    </>
  );
}
