import type { JSX } from "react";

import { PdfRecoverySection } from "../../../features/pdf-export";
import { PdfExportsHeading } from "./pdf-exports-heading";

export default function PdfExportsPage(): JSX.Element {
  return (
    <main id="main-content" tabIndex={-1} className="min-h-screen bg-[var(--color-background)]">
      <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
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
