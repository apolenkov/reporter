"use client";

import type { Role } from "@weeklyreport/shared";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@weeklyreport/ui/components/ui/dialog";
import { Input } from "@weeklyreport/ui/components/ui/forms/controls";
import { type JSX, useId, useRef, useState } from "react";

import { useTranslations } from "../../../i18n/provider";
import {
  filterQuickJumpOptions,
  groupQuickJumpOptions,
  type QuickJumpGroup,
  type QuickJumpOption,
} from "../model/quick-jump-model";
import { useQuickJumpOptions } from "./quick-jump-options";
import { optionDomId, QuickJumpOptionsList } from "./quick-jump-options-list";

interface QuickJumpDialogProps {
  readonly open: boolean;
  readonly role: Role;
  readonly onClose: () => void;
  readonly onSelect: (option: QuickJumpOption) => void;
}

interface QuickJumpInputProps {
  readonly inputRef: React.RefObject<HTMLInputElement | null>;
  readonly listId: string;
  readonly flatLength: number;
  readonly active: QuickJumpOption | undefined;
  readonly activeOptionId: string | undefined;
  readonly query: string;
  readonly onQueryChange: (value: string) => void;
  readonly onMove: (delta: number) => void;
  readonly onChoose: (option: QuickJumpOption | undefined) => void;
}

function handleInputKey(
  event: React.KeyboardEvent,
  { active, onMove, onChoose }: Pick<QuickJumpInputProps, "active" | "onMove" | "onChoose">,
): void {
  if (event.key === "ArrowDown") {
    event.preventDefault();
    onMove(1);
  } else if (event.key === "ArrowUp") {
    event.preventDefault();
    onMove(-1);
  } else if (event.key === "Enter") {
    event.preventDefault();
    onChoose(active);
  }
}

function QuickJumpInput({ inputRef, ...props }: QuickJumpInputProps): JSX.Element {
  const { listId, flatLength } = props;
  const t = useTranslations("keyboard");
  return (
    <Input
      ref={inputRef}
      role="combobox"
      aria-expanded={flatLength > 0}
      aria-controls={flatLength > 0 ? listId : undefined}
      aria-activedescendant={props.activeOptionId}
      aria-autocomplete="list"
      aria-label={t("quickJump.searchLabel")}
      autoComplete="off"
      placeholder={t("quickJump.placeholder")}
      value={props.query}
      onChange={(event) => {
        props.onQueryChange(event.target.value);
      }}
      onKeyDown={(event) => {
        handleInputKey(event, props);
      }}
    />
  );
}

// An empty list before the reads end, or after they fail, is not "nothing found".
const EMPTY_TEXT = {
  ready: "quickJump.empty",
  loading: "quickJump.loading",
  failed: "quickJump.failed",
} as const;

function useQuickJumpSearch(role: Role, listId: string): Search {
  const { options, reads } = useQuickJumpOptions(role);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const groups = groupQuickJumpOptions(filterQuickJumpOptions(options, query));
  const flat = groups.flatMap((group) => group.options);
  const lastIndex = Math.max(flat.length - 1, 0);
  const currentIndex = Math.min(activeIndex, lastIndex);
  const move = (delta: number) => {
    const next = Math.min(Math.max(currentIndex + delta, 0), lastIndex);
    setActiveIndex(next);
    document.getElementById(optionDomId(listId, next))?.scrollIntoView({ block: "nearest" });
  };
  const changeQuery = (value: string) => {
    setQuery(value);
    setActiveIndex(0);
  };
  const found = { groups, flat, active: flat[currentIndex], currentIndex };
  return { ...found, reads, query, changeQuery, move, setActiveIndex };
}

interface Search {
  readonly groups: readonly QuickJumpGroup[];
  readonly flat: readonly QuickJumpOption[];
  readonly active: QuickJumpOption | undefined;
  readonly currentIndex: number;
  readonly reads: ReturnType<typeof useQuickJumpOptions>["reads"];
  readonly query: string;
  readonly changeQuery: (value: string) => void;
  readonly move: (delta: number) => void;
  readonly setActiveIndex: (index: number) => void;
}

interface QuickJumpResultsProps {
  readonly listId: string;
  readonly search: Search;
  readonly onChoose: (option: QuickJumpOption) => void;
}

function NothingListed({ reads }: Pick<Search, "reads">) {
  const t = useTranslations("keyboard");
  return (
    <p role="status" className="px-3 py-6 text-center text-sm text-muted-foreground">
      {t(EMPTY_TEXT[reads])}
    </p>
  );
}

function QuickJumpResults({ listId, search, onChoose }: QuickJumpResultsProps) {
  const t = useTranslations("keyboard");
  if (search.flat.length === 0) return <NothingListed reads={search.reads} />;
  return (
    <div
      id={listId}
      role="listbox"
      aria-label={t("quickJump.title")}
      className="max-h-[min(24rem,55dvh)] space-y-2 overflow-y-auto"
    >
      <QuickJumpOptionsList
        listId={listId}
        groups={search.groups}
        flat={search.flat}
        active={search.active}
        onHover={search.setActiveIndex}
        onChoose={onChoose}
      />
    </div>
  );
}

interface QuickJumpPanelProps {
  readonly role: Role;
  readonly inputRef: React.RefObject<HTMLInputElement | null>;
  readonly onChoose: (option: QuickJumpOption) => void;
}

// Mounted only while the palette is open, so the cache is read and watched just
// then and every opening starts with an empty search.
function QuickJumpPanel({ role, inputRef, onChoose }: QuickJumpPanelProps): JSX.Element {
  const t = useTranslations("keyboard");
  const listId = useId().replaceAll(":", "");
  const search = useQuickJumpSearch(role, listId);
  const { active } = search;
  return (
    <DialogBody className="space-y-2 pb-4">
      <QuickJumpInput
        inputRef={inputRef}
        listId={listId}
        flatLength={search.flat.length}
        active={active}
        activeOptionId={active ? optionDomId(listId, search.currentIndex) : undefined}
        query={search.query}
        onQueryChange={search.changeQuery}
        onMove={search.move}
        onChoose={(option) => {
          if (option) onChoose(option);
        }}
      />
      <QuickJumpResults listId={listId} search={search} onChoose={onChoose} />
      <p className="hidden text-xs text-muted-foreground md:block">{t("quickJump.hint")}</p>
    </DialogBody>
  );
}

function QuickJumpHeader({ descriptionId }: { readonly descriptionId: string }) {
  const t = useTranslations("keyboard");
  return (
    <DialogHeader>
      <DialogTitle>{t("quickJump.title")}</DialogTitle>
      <DialogDescription id={descriptionId}>{t("quickJump.description")}</DialogDescription>
    </DialogHeader>
  );
}

// After a choice the jump target takes the focus, so the dialog must not return it.
function useKeepFocusAfterChoice(onSelect: (option: QuickJumpOption) => void) {
  const selectedRef = useRef(false);
  return {
    choose: (option: QuickJumpOption) => {
      selectedRef.current = true;
      onSelect(option);
    },
    onCloseAutoFocus: (event: Event) => {
      if (selectedRef.current) {
        selectedRef.current = false;
        event.preventDefault();
      }
    },
  };
}

export function QuickJumpDialog(props: QuickJumpDialogProps): JSX.Element {
  const descriptionId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const { choose, onCloseAutoFocus } = useKeepFocusAfterChoice(props.onSelect);

  return (
    <Dialog
      open={props.open}
      onOpenChange={(next) => {
        if (!next) props.onClose();
      }}
    >
      <DialogContent
        size="md"
        initialFocusRef={inputRef}
        aria-describedby={descriptionId}
        onCloseAutoFocus={onCloseAutoFocus}
      >
        <QuickJumpHeader descriptionId={descriptionId} />
        <QuickJumpPanel role={props.role} inputRef={inputRef} onChoose={choose} />
      </DialogContent>
    </Dialog>
  );
}
