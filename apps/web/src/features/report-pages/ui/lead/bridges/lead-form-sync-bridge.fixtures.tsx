import { Button } from "@weeklyreport/ui/components/ui/button";
import { type ComponentProps, type Dispatch, type JSX, type SetStateAction, useState } from "react";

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

type ValueState<T> = [T, Dispatch<SetStateAction<T>>];

interface HarnessState {
  readonly products: Product[];
  readonly setProducts: ValueState<Product[]>[1];
  readonly risks: RiskEntry[];
  readonly setRisks: ValueState<RiskEntry[]>[1];
  readonly risksAddSignal: number;
  readonly setRisksAddSignal: ValueState<number>[1];
  readonly blockerPrefill: RiskPrefillRequest | null;
  readonly setBlockerPrefill: ValueState<RiskPrefillRequest | null>[1];
  readonly bridgeKey: number;
  readonly setBridgeKey: ValueState<number>[1];
}

function useHarnessState({ initialProducts, initialRisks }: HarnessProps): HarnessState {
  const [products, setProducts] = useState(initialProducts);
  const [risks, setRisks] = useState(initialRisks);
  const [risksAddSignal, setRisksAddSignal] = useState(0);
  // Mirror lead-form's quick-add "Blocker": a one-shot severity-blocked prefill
  // routed through the bridge's external channel. It lives in this PERSISTENT
  // parent while `bridgeKey` can remount the Provider (the slides<->edit toggle).
  const [blockerPrefill, setBlockerPrefill] = useState<RiskPrefillRequest | null>(null);
  const [bridgeKey, setBridgeKey] = useState(0);
  return {
    ...{ products, setProducts, risks, setRisks, risksAddSignal, setRisksAddSignal },
    ...{ blockerPrefill, setBlockerPrefill, bridgeKey, setBridgeKey },
  };
}

function HarnessButton({
  label,
  onClick,
}: {
  readonly label: string;
  readonly onClick: () => void;
}) {
  return (
    <Button type="button" variant="outline" onClick={onClick}>
      {label}
    </Button>
  );
}

function RiskButtons({ state }: { readonly state: HarnessState }) {
  return (
    <>
      <HarnessButton
        label="+ Add risk"
        onClick={() => {
          state.setRisksAddSignal((v) => v + 1);
        }}
      />
      <HarnessButton
        label="Quick-add Blocker"
        onClick={() => {
          state.setBlockerPrefill((prev) => ({
            signal: (prev?.signal ?? 0) + 1,
            productId: state.products[0]?.id ?? "",
            stageNames: [],
            severity: "blocked",
          }));
        }}
      />
    </>
  );
}

function HarnessSections({
  state,
  readOnly,
}: {
  readonly state: HarnessState;
  readonly readOnly: boolean | undefined;
}) {
  return (
    <>
      <section>
        <h2>SDLC</h2>
        <LeadFormSyncBridge.Pipeline />
      </section>
      <section>
        <h2>Risks</h2>
        {!readOnly && <RiskButtons state={state} />}
        <HarnessButton
          label="Remount bridge"
          onClick={() => {
            state.setBridgeKey((k) => k + 1);
          }}
        />
        <LeadFormSyncBridge.Risks />
      </section>
    </>
  );
}

function changeHandlers(
  state: HarnessState,
  { onProductsChangeSpy, onRisksChangeSpy }: HarnessProps,
): Pick<ComponentProps<typeof LeadFormSyncBridge.Provider>, "onProductsChange" | "onRisksChange"> {
  return {
    onProductsChange: (next) => {
      state.setProducts((previous) => {
        const resolved = typeof next === "function" ? next(previous) : next;
        onProductsChangeSpy?.(resolved);
        return [...resolved];
      });
    },
    onRisksChange: (next) => {
      state.setRisks([...next]);
      onRisksChangeSpy?.(next);
    },
  };
}

export function Harness(props: Readonly<HarnessProps>): JSX.Element {
  const { readOnly, displayRisks } = props;
  const state = useHarnessState(props);

  // Mirror what lead-form.tsx does: derive owned stages per product so the
  // RiskEditDialog stage selector is populated in integration tests.
  function stagesForProduct(productId: string): readonly string[] {
    const product = state.products.find((p) => p.id === productId);
    return (product?.stages ?? []).filter((s) => s.ownership === "mine").map((s) => s.stageName);
  }

  return (
    <LeadFormSyncBridge.Provider
      key={state.bridgeKey}
      products={state.products}
      risks={state.risks}
      readOnly={readOnly}
      {...(displayRisks ? { displayRisks } : {})}
      risksAddSignal={state.risksAddSignal}
      externalRiskPrefill={state.blockerPrefill}
      stagesForProduct={stagesForProduct}
      {...changeHandlers(state, props)}
    >
      <HarnessSections state={state} readOnly={readOnly} />
    </LeadFormSyncBridge.Provider>
  );
}
