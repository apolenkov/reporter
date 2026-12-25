import type { JSX } from "react";

import { PdfRecoverySection } from "../../../features/pdf-export";
import { pageMetadata } from "../../../shared/server/organization/page-metadata";
import { PdfExportsHeading } from "./pdf-exports-heading";

export const generateMetadata = pageMetadata("pdfExports");

export default function PdfExportsPage(): JSX.Element {
  return (
    <main id="main-content" tabIndex={-1} className="flex-1 bg-[var(--color-background)]">
      <div className="mx-auto max-w-7xl px-[var(--app-gutter)] py-6">
        <div className="space-y-6">
          <PdfExportsHeading />
          <div className="rounded-[var(--radius)] border border-[var(--color-border)] bg-[var(--color-card)] p-6 shadow-sm">
            <PdfRecoverySection />
          </div>
        </div>
      </div>
    </main>
  );
}
