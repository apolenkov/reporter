import { Button } from "@weeklyreport/ui/components/ui/button";
import {
  createContext,
  type JSX,
  type ReactNode,
  useContext,
  useEffect,
  useId,
  useState,
} from "react";

import { useTranslations } from "../../../../i18n/provider";
import type { StatusOverviewCreateTarget } from "../../model/status-overview-next-step/status-overview";
import { OverviewRecordContext } from "./overview-record-context";

/** A pasted list held back from writing because some of it already exists. */
export interface PastedBlock {
  readonly lines: readonly string[];
  readonly rawCount: number;
  readonly duplicates: number;
}

interface PendingProps {
  readonly retry?: (() => void) | undefined;
  readonly reason?: string | undefined;
  readonly block: PastedBlock;
  readonly week: string;
  readonly onAddAnyway: () => void;
  readonly onKeepText: () => void;
}
export function PendingPaste(props: PendingProps): JSX.Element {
  const { reason, block, week, onAddAnyway, onKeepText } = props;
  const t = useTranslations("leadOverview");
  const header = useTranslations("leadHeader");
  const tc = useTranslations("common");
  const button = { disabled: Boolean(reason), type: "button", size: "touch" } as const;
  return (
    <div
      role="status"
      className="mt-1 flex flex-wrap items-center gap-1 text-compact font-medium text-[var(--color-primary)]"
    >
      <span>{t("dp.paste", { count: block.duplicates, week })}</span>
      <Button {...button} variant="outline" onClick={onAddAnyway}>
        {t("dp.anyway")}
      </Button>
      <Button {...button} variant="ghost" onClick={onKeepText}>
        {tc("actions.cancel")}
      </Button>
      {props.retry && (
        <Button type="button" variant="outline" onClick={props.retry}>
          {header("header.retrySave")}
        </Button>
      )}
      {reason && <span>{reason}</span>}
    </div>
  );
}

function useHeldPaste(block: PastedBlock | null, target: StatusOverviewCreateTarget) {
  const { onReasonDraft } = useContext(OverviewRecordContext);
  const t = useTranslations("leadErrors");
  const id = useId();
  const key = `unsaved:paste:${id}`;
  const focus = `add:${target.unitKind}:${target.unitId}${target.source === "current" ? "" : ":next"}`;
  useEffect(() => {
    if (!block) return;
    onReasonDraft?.(key, {
      label: t("overview.unsavedUpdate", { text: block.lines.join("\n") }),
      overviewFocus: focus,
    });
    return () => onReasonDraft?.(key, null);
  }, [block, focus, key, onReasonDraft, t]);
}

interface Held {
  readonly target: StatusOverviewCreateTarget;
  readonly name: string;
  readonly block: PastedBlock;
}
interface Writers {
  readonly retry: (() => void) | undefined;
  readonly blocked: boolean;
  readonly save: (
    target: StatusOverviewCreateTarget,
    lines: readonly string[],
    count: number,
  ) => Promise<boolean>;
  readonly create: (target: StatusOverviewCreateTarget, text: string) => boolean;
}
function lane(target: StatusOverviewCreateTarget) {
  return [target.unitKind, target.unitId, target.source].join(":");
}
export const HeldContext = createContext<{
  count: React.Dispatch<React.SetStateAction<number>>;
  has: (target: StatusOverviewCreateTarget) => boolean;
  hold: (entry: Held) => void;
} | null>(null);

interface NoticeProps {
  readonly entry: Held;
  readonly writers: Writers;
  readonly clear: () => void;
}
function useHeldActions({ entry, writers, clear }: NoticeProps) {
  const { target, block } = entry;
  useHeldPaste(block, target);
  const [busy, setBusy] = useState(false);
  const shell = useTranslations("leadShell");
  const errors = useTranslations("leadErrors");
  const save = async () => {
    setBusy(true);
    try {
      if (await writers.save(target, block.lines, block.rawCount)) clear();
    } finally {
      setBusy(false);
    }
  };
  const blocked = writers.blocked ? shell("grid.blockedVerdict") : undefined;
  const retry = busy && !blocked ? writers.retry : undefined;
  const waiting = busy ? errors("overview.stillSavingPreviousUpdate") : undefined;
  const reason = retry ? errors("overview.saveNotConfirmedToast") : (blocked ?? waiting);
  return { reason, save, retry };
}

function HeldNotice(props: NoticeProps) {
  const { entry, writers, clear } = props;
  const { target, block, name } = entry;
  const t = useTranslations("leadOverview");
  const { reason, save, retry } = useHeldActions(props);
  return (
    <div>
      <strong>{name}</strong>
      <PendingPaste
        block={block}
        week={t(target.source === "current" ? "dp.wc" : "dp.wn")}
        reason={reason}
        retry={retry}
        onAddAnyway={() => {
          void save();
        }}
        onKeepText={() => {
          if (writers.create(target, block.lines.join("\n"))) clear();
        }}
      />
    </div>
  );
}

export function useBlockHeldPastes(): void {
  const count = useContext(HeldContext)?.count;
  useEffect(() => {
    if (!count) return;
    count((n) => n + 1);
    return () => {
      count((n) => n - 1);
    };
  }, [count]);
}
export function HeldPastes({
  children,
  ...writers
}: Writers & { readonly children: ReactNode }): JSX.Element {
  const [open, count] = useState(0);
  const [entries, setEntries] = useState<readonly Held[]>([]);
  const value = {
    count,
    has: (target: StatusOverviewCreateTarget) =>
      entries.some((e) => lane(e.target) === lane(target)),
    hold: (entry: Held) => {
      setEntries((prev) => [...prev, entry]);
    },
  };
  return (
    <HeldContext.Provider value={value}>
      {entries.map((entry) => (
        <HeldNotice
          key={lane(entry.target)}
          entry={entry}
          writers={{ ...writers, blocked: writers.blocked || open > 0 }}
          clear={() => {
            setEntries((prev) => prev.filter((e) => e !== entry));
          }}
        />
      ))}
      {children}
    </HeldContext.Provider>
  );
}
