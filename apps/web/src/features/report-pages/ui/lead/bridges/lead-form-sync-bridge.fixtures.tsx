import { Button } from "@weeklyreport/ui/components/ui/button";
import { type JSX, useState } from "react";

import type { Product, RiskEntry } from "../../../../report-sections";
import { LeadFormSyncBridge, type RiskPrefillRequest } from "./lead-form-sync-bridge";

export const { toast } = await import("sonner");

export function buildProduct(overrides?: Partial<Product>): Product {
  return {
    id: "crm",
    name: "CRM Platform",
    overallStatus: "on-track",
    stages: [
      {
        stageName: "Planning",
        status: "on-track",
        ownership: "locked",
        assignee: "PM",
      },
      {
        stageName: "Dev",
        status: "on-track",
        ownership: "mine",
        assignee: "Тимлид 1",
      },
      {
        stageName: "Testing",
        status: "on-track",
        ownership: "mine",
        assignee: "Тимлид 1",
      },
    ],
    ...overrides,
  };
}

export interface HarnessProps {
  initialProducts: Product[];
  initialRisks: RiskEntry[];
  readOnly?: boolean;
  // Includes foreign risks so the render and coverage paths are exercised.
  displayRisks?: RiskEntry[];
  onProductsChangeSpy?: (next: readonly Product[]) => void;
  onRisksChangeSpy?: (next: readonly RiskEntry[]) => void;
}

export function Harness({
  initialProducts,
  initialRisks,
  readOnly,
  displayRisks,
  onProductsChangeSpy,
  onRisksChangeSpy,
}: HarnessProps): JSX.Element {
  const [products, setProducts] = useState(initialProducts);
  const [risks, setRisks] = useState(initialRisks);
  const [risksAddSignal, setRisksAddSignal] = useState(0);
  // Mirror lead-form's quick-add "Blocker": a one-shot severity-blocked prefill
  // routed through the bridge's external channel. It lives in this PERSISTENT
  // parent while `bridgeKey` can remount the Provider (the slides<->edit toggle).
  const [blockerPrefill, setBlockerPrefill] = useState<RiskPrefillRequest | null>(null);
  const [bridgeKey, setBridgeKey] = useState(0);

  // Mirror what lead-form.tsx does: derive owned stages per product so the
  // RiskEditDialog stage selector is populated in integration tests.
  function stagesForProduct(productId: string): readonly string[] {
    const product = products.find((p) => p.id === productId);
    return (product?.stages ?? []).filter((s) => s.ownership === "mine").map((s) => s.stageName);
  }

  return (
    <LeadFormSyncBridge.Provider
      key={bridgeKey}
      products={products}
      risks={risks}
      readOnly={readOnly}
      {...(displayRisks ? { displayRisks } : {})}
      risksAddSignal={risksAddSignal}
      externalRiskPrefill={blockerPrefill}
      stagesForProduct={stagesForProduct}
      onProductsChange={(next) => {
        setProducts((previous) => {
          const resolved = typeof next === "function" ? next(previous) : next;
          onProductsChangeSpy?.(resolved);
          return [...resolved];
        });
      }}
      onRisksChange={(next) => {
        setRisks([...next]);
        onRisksChangeSpy?.(next);
      }}
    >
      <section>
        <h2>SDLC</h2>
        <LeadFormSyncBridge.Pipeline />
      </section>
      <section>
        <h2>Risks</h2>
        {!readOnly && (
          <Button type="button" variant="outline" onClick={() => setRisksAddSignal((v) => v + 1)}>
            + Add risk
          </Button>
        )}
        {!readOnly && (
          <Button
            type="button"
            variant="outline"
            onClick={() =>
              setBlockerPrefill((prev) => ({
                signal: (prev?.signal ?? 0) + 1,
                productId: products[0]?.id ?? "",
                stageNames: [],
                severity: "blocked",
              }))
            }
          >
            Quick-add Blocker
          </Button>
        )}
        <Button type="button" variant="outline" onClick={() => setBridgeKey((k) => k + 1)}>
          Remount bridge
        </Button>
        <LeadFormSyncBridge.Risks />
      </section>
    </LeadFormSyncBridge.Provider>
  );
}
