"use client";

import { Badge } from "@weeklyreport/ui/components/ui/badge";
import { ArrowRight } from "lucide-react";
import type { ComponentProps, CSSProperties } from "react";
import type { JSX } from "react";

import { useTranslations } from "../../../../i18n/provider";
import { HintTooltip } from "../../../../shared/ui/report-shell/reason-tooltip";
import type { StageStatus } from "../../../report-sections";
import type { Product } from "../../../report-sections";
import { STAGE_CHIP_BOX_HEIGHT, StageChip } from "../../../report-sections";
import type { ProductPipelineView } from "../../model/sdlc-pipeline-view";
import { CollapsedStagesIndicator } from "./sdlc-collapsed-indicator";

const COMPLETENESS_RING_WIDTH = "1.5px";
const COMPLETENESS_RING_STYLE = "dashed";
const COMPLETENESS_RING_RADIUS = "var(--radius-pill)";
// Wide stages keep one equal track, while leaving enough room for the longest
// canonical name (Development) beside its icon and status glyph.
const SDLC_STAGE_WIDE_WIDTH = "9rem";

interface SdlcStagesStyle extends CSSProperties {
  readonly "--sdlc-stage-width": string;
}

const SDLC_STAGES_STYLE: SdlcStagesStyle = {
  minHeight: STAGE_CHIP_BOX_HEIGHT,
  "--sdlc-stage-width": SDLC_STAGE_WIDE_WIDTH,
};

interface SdlcProductCardProps {
  readonly product: Product;
  readonly view: ProductPipelineView;
  readonly readOnly: boolean;
  readonly onStatusChange: (productId: string, stageName: string, newStatus: StageStatus) => void;
}

// Product header — pulsing red dot (`@keyframes risk-pulse` in app.css)
// flags active blockers without requiring the label to be read.
function ProductHeading({ product }: { readonly product: Product }) {
  return (
    <div className="flex min-w-0 items-center gap-2">
      <h3 className="text-base font-semibold tracking-[-0.01em] text-[var(--color-primary)]">
        {product.name}
      </h3>
      {product.riskSummary && (
        <Badge tone="dangerSubtle" className="min-w-0 shrink gap-1 px-2">
          <span
            className="risk-pulse inline-block h-1.5 w-1.5 flex-shrink-0 rounded-full bg-[var(--color-destructive)]"
            aria-hidden="true"
          />
          <span className="min-w-0 break-words">{product.riskSummary}</span>
        </Badge>
      )}
    </div>
  );
}

// Own-input completeness (right side, neutral): dashed ring while
// incomplete + N/M counter. Health stays on the left edge.
function CompletenessPill({
  completeness,
  showRing,
}: {
  readonly completeness: ProductPipelineView["completeness"];
  readonly showRing: boolean;
}) {
  const t = useTranslations("leadPeriod");
  const hint = completeness.complete ? t("pipeline.complete") : t("pipeline.completeHint");
  return (
    <HintTooltip content={hint} describedBy>
      <span
        className="inline-flex items-center gap-1 px-2 py-0.5 text-xs font-medium text-[var(--color-muted-foreground)]"
        style={{
          borderRadius: COMPLETENESS_RING_RADIUS,
          border: showRing
            ? `${COMPLETENESS_RING_WIDTH} ${COMPLETENESS_RING_STYLE} var(--color-muted-foreground)`
            : `${COMPLETENESS_RING_WIDTH} solid transparent`,
        }}
        data-complete={completeness.complete}
      >
        {completeness.filled}/{completeness.total} {t("pipeline.ownStages")}
      </span>
    </HintTooltip>
  );
}

type StageChipProps = ComponentProps<typeof StageChip>;

function StageConnector({ isOwnEdge }: { readonly isOwnEdge: boolean }) {
  return (
    <span
      aria-hidden="true"
      data-testid="sdlc-stage-connector"
      data-own-edge={isOwnEdge}
      className="hidden shrink-0 items-center justify-center lg:flex"
      style={{
        height: STAGE_CHIP_BOX_HEIGHT,
        color: isOwnEdge ? "var(--color-brand-accent)" : "var(--color-muted-foreground)",
      }}
    >
      <ArrowRight className="h-3.5 w-3.5" strokeWidth={2.25} />
    </span>
  );
}

interface StageStepProps {
  readonly stage: StageChipProps["stage"];
  readonly showConnector: boolean;
  readonly isOwnEdge: boolean;
  readonly rawStatus: StageChipProps["rawStatus"];
  readonly readOnly: boolean;
  readonly onStatusChange: StageChipProps["onStatusChange"];
}

function StageStep({
  stage,
  showConnector,
  isOwnEdge,
  rawStatus,
  readOnly,
  onStatusChange,
}: StageStepProps) {
  return (
    <>
      {showConnector && <StageConnector isOwnEdge={isOwnEdge} />}
      <div
        data-testid="sdlc-stage-row"
        className="w-full min-w-0 lg:max-w-[var(--sdlc-stage-width)] lg:flex-1 lg:basis-0"
      >
        <StageChip
          stage={stage}
          rawStatus={rawStatus}
          readOnly={readOnly}
          onStatusChange={onStatusChange}
        />
      </div>
    </>
  );
}

interface StagesRowProps {
  readonly productId: string;
  readonly view: ProductPipelineView;
  readonly readOnly: boolean;
  readonly onStatusChange: SdlcProductCardProps["onStatusChange"];
}

function VisibleStageSteps({ productId, view, readOnly, onStatusChange }: StagesRowProps) {
  const { rawProduct, visibleStages } = view;
  return visibleStages.map((stage, index) => (
    <StageStep
      key={stage.stageName}
      stage={stage}
      showConnector={index > 0}
      isOwnEdge={stage.ownership === "mine" || visibleStages[index - 1]?.ownership === "mine"}
      rawStatus={
        rawProduct.stages.find((rs) => rs.stageName === stage.stageName)?.status ?? stage.status
      }
      readOnly={readOnly}
      onStatusChange={(name, status) => {
        onStatusChange(productId, name, status);
      }}
    />
  ));
}

function StagesRow({ productId, view, readOnly, onStatusChange }: StagesRowProps) {
  const { hiddenStages, hiddenReveal, hiddenStatuses, hiddenColors } = view;

  return (
    <div
      data-testid="sdlc-stages"
      className="grid w-full min-w-0 grid-cols-2 items-start gap-x-2 gap-y-3 pb-1 md:grid-cols-4 lg:flex lg:flex-nowrap lg:justify-center lg:gap-1"
      style={SDLC_STAGES_STYLE}
    >
      <VisibleStageSteps
        productId={productId}
        view={view}
        readOnly={readOnly}
        onStatusChange={onStatusChange}
      />
      {/* Mine-only: hover reveals hidden stages; border+text follow status scale. */}
      {hiddenStages.length > 0 && (
        <CollapsedStagesIndicator
          reveal={hiddenReveal}
          statuses={hiddenStatuses}
          colors={hiddenColors}
          count={hiddenStages.length}
        />
      )}
    </div>
  );
}

function CardHeader({
  product,
  view,
  readOnly,
}: Pick<SdlcProductCardProps, "product" | "view" | "readOnly">) {
  return (
    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
      <ProductHeading product={product} />
      {!readOnly && view.completeness.total > 0 && (
        <CompletenessPill completeness={view.completeness} showRing={view.showCompletenessRing} />
      )}
    </div>
  );
}

export function SdlcProductCard({
  product,
  view,
  readOnly,
  onStatusChange,
}: SdlcProductCardProps): JSX.Element {
  const t = useTranslations("leadPeriod");
  return (
    <div className="rounded-xl p-4" style={view.cardStyle}>
      <CardHeader product={product} view={view} readOnly={readOnly} />

      {/* Stages row: products with no owned stage still render health above
      and a brief note instead of an empty grid. */}
      {view.showNoOwnStagesNote ? (
        <p className="pb-1 text-compact italic text-[var(--color-muted-foreground)]">
          {t("pipeline.noOwnStages")}
        </p>
      ) : (
        <StagesRow
          productId={product.id}
          view={view}
          readOnly={readOnly}
          onStatusChange={onStatusChange}
        />
      )}
    </div>
  );
}
