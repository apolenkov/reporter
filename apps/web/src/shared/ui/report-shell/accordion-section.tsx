"use client";

import { Button } from "@weeklyreport/ui/components/ui/button";
import { type JSX, useId, useState } from "react";

import { useTranslations } from "../../../i18n/provider";
import { RotatingChevron } from "./report-breadcrumb/rotating-chevron";

/** Identifies an event that should reveal a collapsed accordion section. */
export type AccordionOpenSignal = number | string | undefined;

interface AccordionSectionProps {
  readonly icon: React.ReactNode;
  readonly title: string;
  readonly titleColor?: string;
  readonly badge?: string | undefined;
  readonly badgeStyle?: React.CSSProperties | undefined;
  readonly subtitle?: string | undefined;
  readonly defaultOpen?: boolean;
  // Set by the parent's "Toggle All" to force every section into one state.
  readonly groupExpanded?: boolean | undefined;
  // A changed signal opens the section. Its initial value only establishes the
  // baseline, so mounting with an existing signal preserves defaultOpen.
  readonly openSignal?: AccordionOpenSignal;
  readonly testId?: string | undefined;
  readonly actions?: React.ReactNode;
  readonly children: React.ReactNode;
}

type AccordionHeadingProps = Pick<
  AccordionSectionProps,
  "icon" | "title" | "badge" | "badgeStyle" | "subtitle"
> & { readonly titleColor: string };

function AccordionBadge({
  label,
  style,
}: {
  readonly label: string;
  readonly style: React.CSSProperties | undefined;
}) {
  return (
    <span
      className="inline-flex items-center rounded-[var(--radius-pill)] bg-[var(--color-muted)] px-2.5 py-0.5 text-compact font-semibold text-[var(--color-muted-foreground)]"
      style={style}
    >
      <span className="sr-only">{" ("}</span>
      {label}
      <span className="sr-only">)</span>
    </span>
  );
}

function AccordionHeading({
  icon,
  title,
  titleColor,
  badge,
  badgeStyle,
  headingId,
}: Omit<AccordionHeadingProps, "subtitle"> & { readonly headingId: string }) {
  return (
    <span className="block min-w-0">
      <span className="flex items-center gap-3">
        {icon}
        <span
          id={headingId}
          className="text-base font-semibold tracking-[-0.01em]"
          style={{ color: titleColor }}
        >
          {title}
        </span>
        {badge && <AccordionBadge label={badge} style={badgeStyle} />}
      </span>
    </span>
  );
}

// Rendered only alongside `actions`: the heading button then holds no chevron,
// so this dedicated control carries the expand/collapse affordance.
function AccordionActionsToggle({
  expanded,
  title,
  panelId,
  onToggle,
}: {
  readonly expanded: boolean;
  readonly title: string;
  readonly panelId: string;
  readonly onToggle: () => void;
}) {
  const t = useTranslations("leadRecords");
  return (
    <Button
      variant="bare"
      type="button"
      className="flex h-10 w-10 max-md:min-h-[var(--touch-target-min)] max-md:min-w-[var(--touch-target-min)] shrink-0 items-center justify-center rounded-[var(--radius-pill)] transition-colors hover:bg-[var(--color-card)]"
      onClick={onToggle}
      aria-label={
        expanded ? t("shared.feedback.collapse", { title }) : t("shared.feedback.expand", { title })
      }
      aria-expanded={expanded}
      aria-controls={panelId}
    >
      <RotatingChevron expanded={expanded} />
    </Button>
  );
}

interface AccordionPanelProps {
  readonly panelId: string;
  readonly headingId: string;
  readonly expanded: boolean;
  readonly children: React.ReactNode;
}

function AccordionPanel({ panelId, headingId, expanded, children }: AccordionPanelProps) {
  return (
    <div
      id={panelId}
      role="region"
      aria-labelledby={headingId}
      data-print-expand="true"
      className={`grid transition-[grid-template-rows] duration-300 motion-reduce:transition-none ${
        expanded ? "grid-rows-[1fr]" : "grid-rows-[0fr]"
      }`}
    >
      <div
        className="min-h-0 overflow-hidden"
        inert={expanded ? undefined : true}
        aria-hidden={!expanded}
      >
        <div className="px-5 pb-5 pt-2">{children}</div>
      </div>
    </div>
  );
}

interface AccordionHeaderProps {
  readonly heading: AccordionHeadingProps;
  readonly headingId: string;
  readonly expanded: boolean;
  readonly panelId: string;
  readonly actions?: React.ReactNode;
  readonly onToggle: () => void;
}

function AccordionHeadingButton({
  heading,
  headingId,
  expanded,
  panelId,
  actions,
  onToggle,
}: AccordionHeaderProps) {
  return (
    <Button
      variant="bare"
      type="button"
      data-print-content="true"
      className="flex w-full min-w-0 items-center justify-between gap-3 text-left"
      onClick={onToggle}
      aria-expanded={expanded}
      aria-controls={panelId}
      aria-describedby={heading.subtitle ? `${headingId}-subtitle` : undefined}
    >
      <AccordionHeading {...heading} headingId={headingId} />
      {!actions && <RotatingChevron expanded={expanded} />}
    </Button>
  );
}

function AccordionHeaderActions({
  heading,
  expanded,
  panelId,
  actions,
  onToggle,
}: AccordionHeaderProps) {
  if (!actions) return null;
  return (
    <>
      <div className="flex shrink-0 items-center gap-2 max-sm:ml-auto">{actions}</div>
      <AccordionActionsToggle
        expanded={expanded}
        title={heading.title}
        panelId={panelId}
        onToggle={onToggle}
      />
    </>
  );
}

function AccordionHeader(props: AccordionHeaderProps) {
  const { heading, headingId, actions } = props;
  const hasActions = actions !== null && actions !== undefined;
  return (
    <div
      className={`flex w-full items-center justify-between gap-3 p-5 transition-colors hover:bg-[var(--color-surface-hover)] ${hasActions ? "max-sm:flex-wrap" : ""}`}
    >
      <div className={`min-w-0 flex-1 ${hasActions ? "max-sm:basis-full" : ""}`}>
        <h2>
          <AccordionHeadingButton {...props} />
        </h2>
        {heading.subtitle && (
          <p
            id={`${headingId}-subtitle`}
            className="mt-1 text-compact text-[var(--color-muted-foreground)]"
          >
            {heading.subtitle}
          </p>
        )}
      </div>
      <AccordionHeaderActions {...props} />
    </div>
  );
}

function currentOverrideFor(
  signalChanged: boolean,
  groupChanged: boolean,
  storedOverride: boolean | null,
): boolean | null {
  if (signalChanged) return true;
  if (groupChanged) return null;
  return storedOverride;
}

// Each `groupExpanded` change clears the individual override, so a group command
// wins; a later local click overrides it again until the next group change. A
// subsequent `openSignal` change opens the section even after a local collapse.
function useAccordionExpansion(
  groupExpanded: boolean | undefined,
  defaultOpen: boolean,
  openSignal: AccordionOpenSignal,
): { readonly expanded: boolean; readonly toggleExpanded: () => void } {
  const [expansion, setExpansion] = useState<{
    readonly groupExpanded: boolean | undefined;
    readonly openSignal: AccordionOpenSignal;
    readonly override: boolean | null;
  }>({ groupExpanded, openSignal, override: null });
  const groupChanged = expansion.groupExpanded !== groupExpanded;
  const signalChanged = expansion.openSignal !== openSignal;
  if (groupChanged || signalChanged) {
    setExpansion({
      groupExpanded,
      openSignal,
      override: signalChanged ? true : null,
    });
  }
  const currentOverride = currentOverrideFor(signalChanged, groupChanged, expansion.override);
  const expanded = currentOverride ?? groupExpanded ?? defaultOpen;
  return {
    expanded,
    toggleExpanded: () => {
      setExpansion({ groupExpanded, openSignal, override: !expanded });
    },
  };
}

// Stable id on the collapsible panel so both toggles can point their
// aria-controls at it; derived from testId when present, else a unique id.
function useAccordionIds(testId: string | undefined) {
  const generatedId = useId();
  const panelId = testId ? `${testId}-panel` : generatedId;
  return { panelId, headingId: `${panelId}-title` };
}

export function AccordionSection(props: AccordionSectionProps): JSX.Element {
  const { defaultOpen = true, testId, actions, children } = props;
  const { icon, title, titleColor = "var(--color-primary)", badge, badgeStyle, subtitle } = props;
  const { expanded, toggleExpanded } = useAccordionExpansion(
    props.groupExpanded,
    defaultOpen,
    props.openSignal,
  );
  const { panelId, headingId } = useAccordionIds(testId);

  return (
    <div
      data-testid={testId}
      data-feedback-anchor={testId}
      className="card-surface card-surface-hover transition-shadow"
    >
      <AccordionHeader
        heading={{ icon, title, titleColor, badge, badgeStyle, subtitle }}
        headingId={headingId}
        expanded={expanded}
        panelId={panelId}
        actions={actions}
        onToggle={toggleExpanded}
      />
      <AccordionPanel panelId={panelId} headingId={headingId} expanded={expanded}>
        {children}
      </AccordionPanel>
    </div>
  );
}
