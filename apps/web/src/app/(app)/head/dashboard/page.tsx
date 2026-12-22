import type { JSX } from "react";

import { DashboardPage } from "../../../../features/dashboard";
import { pageMetadata } from "../../../../shared/server/organization/page-metadata";

export const generateMetadata = pageMetadata("dashboard");

export default function HeadDashboardPage(): JSX.Element {
  return (
    <main id="main-content" tabIndex={-1} className="flex-1 bg-[var(--color-background)]">
      <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
        <DashboardPage />
      </div>
    </main>
  );
}
