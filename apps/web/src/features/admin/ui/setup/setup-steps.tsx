import type { AdminSnapshot } from "@weeklyreport/shared";
import { CircleCheck, CircleDashed } from "lucide-react";
import Link from "next/link";
import { type JSX, useId } from "react";

import { useTranslations } from "../../../../i18n/provider";
import { ADMIN_ROUTE } from "../../../../shared/ui/navigation/nav-links/nav-links";

const SETUP_STEPS = ["groups", "users", "products", "periods"] as const;
type SetupStep = (typeof SETUP_STEPS)[number];

function completedSteps(snapshot: AdminSnapshot): Readonly<Record<SetupStep, boolean>> {
  return {
    groups: snapshot.groups.some((group) => !group.archived),
    users: snapshot.users.some((user) => user.role === "lead" && user.isActive),
    products: snapshot.projects.some((product) => !product.archived),
    periods: snapshot.periods.length > 0,
  };
}

/** The order of the first launch; it leaves the page once a group, a Reporter, a product and a period exist. */
export function SetupSteps({ snapshot }: { readonly snapshot: AdminSnapshot }): JSX.Element | null {
  const t = useTranslations("adminCore");
  const titleId = useId();
  const done = completedSteps(snapshot);
  const current = SETUP_STEPS.find((step) => !done[step]);
  if (current === undefined) return null;
  return (
    <section
      aria-labelledby={titleId}
      className="space-y-3 rounded-lg border border-border bg-surface-empty p-4"
    >
      <h2 id={titleId} className="text-base font-semibold text-foreground">
        {t("setup.title")}
      </h2>
      <ol className="space-y-1">
        {SETUP_STEPS.map((step) => (
          <li key={step} aria-current={step === current ? "step" : undefined}>
            <Link
              href={`${ADMIN_ROUTE}?tab=${step}`}
              className="flex min-h-(--touch-target-min) items-center gap-2 text-sm text-foreground underline-offset-4 hover:underline"
            >
              {done[step] ? (
                <CircleCheck aria-hidden="true" className="size-5 shrink-0 text-primary" />
              ) : (
                <CircleDashed
                  aria-hidden="true"
                  className="size-5 shrink-0 text-muted-foreground"
                />
              )}
              <span className={step === current ? "font-semibold" : undefined}>
                {t(`setup.steps.${step}`)}
              </span>
              {done[step] ? <span className="sr-only">{`, ${t("setup.done")}`}</span> : null}
            </Link>
          </li>
        ))}
      </ol>
    </section>
  );
}
