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

interface QuickJumpDialogProps {
  readonly open: boolean;
  readonly role: Role;
  readonly onClose: () => void;
  readonly onSelect: (option: QuickJumpOption) => void;
}

function optionDomId(listId: string, index: number): string {
  return `${listId}-option-${String(index)}`;
}

function QuickJumpOptionsList({
  listId,
  groups,
  flat,
  active,
  onHover,
  onChoose,
}: {
  readonly listId: string;
  readonly groups: readonly QuickJumpGroup[];
  readonly flat: readonly QuickJumpOption[];
  readonly active: QuickJumpOption | undefined;
  readonly onHover: (index: number) => void;
  readonly onChoose: (option: QuickJumpOption) => void;
}): JSX.Element {
  const t = useTranslations("keyboard");
  const optionIndex = new Map(flat.map((option, index) => [option.id, index]));
  return (
    <>
      {groups.map((group) => (
        <div key={group.group} role="group" aria-labelledby={`${listId}-${group.group}`}>
          <p
            id={`${listId}-${group.group}`}
            className="px-2 py-1 text-xs font-semibold tracking-wide text-muted-foreground uppercase"
          >
            {t(`quickJump.groups.${group.group}`)}
          </p>
          <ul role="presentation" className="space-y-0.5">
            {group.options.map((option) => {
              const index = optionIndex.get(option.id) ?? 0;
              const selected = option.id === active?.id;
              return (
                <li
                  key={option.id}
                  id={optionDomId(listId, index)}
                  role="option"
                  aria-selected={selected}
                  data-active={selected ? "true" : undefined}
                  className={`flex min-h-11 cursor-pointer flex-wrap items-baseline justify-between gap-2 rounded-md px-2 py-1.5 text-sm ${
                    selected
                      ? "bg-[var(--color-toggle-active)] text-primary-foreground"
                      : "hover:bg-[var(--color-muted)]"
                  }`}
                  onMouseDown={(event) => {
                    event.preventDefault();
                  }}
                  onMouseMove={() => {
                    onHover(index);
                  }}
                  onClick={() => {
                    onChoose(option);
                  }}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      onChoose(option);
                    }
                  }}
                >
                  <span className="min-w-0 break-words">{option.label}</span>
                  {option.detail ? (
                    <span
                      className={`min-w-0 break-words text-xs ${selected ? "" : "text-muted-foreground"}`}
                    >
                      {option.detail}
                    </span>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </>
  );
}

function QuickJumpInput({
  inputRef,
  listId,
  flatLength,
  active,
  activeOptionId,
  query,
  onQueryChange,
  onMove,
  onChoose,
}: {
  readonly inputRef: React.RefObject<HTMLInputElement | null>;
  readonly listId: string;
  readonly flatLength: number;
  readonly active: QuickJumpOption | undefined;
  readonly activeOptionId: string | undefined;
  readonly query: string;
  readonly onQueryChange: (value: string) => void;
  readonly onMove: (delta: number) => void;
  readonly onChoose: (option: QuickJumpOption | undefined) => void;
}): JSX.Element {
  const t = useTranslations("keyboard");
  return (
    <Input
      ref={inputRef}
      role="combobox"
      aria-expanded={flatLength > 0}
      aria-controls={flatLength > 0 ? listId : undefined}
      aria-activedescendant={activeOptionId}
      aria-autocomplete="list"
      aria-label={t("quickJump.searchLabel")}
      autoComplete="off"
      placeholder={t("quickJump.placeholder")}
      value={query}
      onChange={(event) => {
        onQueryChange(event.target.value);
      }}
      onKeyDown={(event) => {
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

// Mounted only while the palette is open, so the cache is read and watched just
// then and every opening starts with an empty search.
function QuickJumpPanel({
  role,
  inputRef,
  onChoose,
}: {
  readonly role: Role;
  readonly inputRef: React.RefObject<HTMLInputElement | null>;
  readonly onChoose: (option: QuickJumpOption) => void;
}): JSX.Element {
  const t = useTranslations("keyboard");
  const listId = useId().replaceAll(":", "");
  const { options, reads } = useQuickJumpOptions(role);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const groups = groupQuickJumpOptions(filterQuickJumpOptions(options, query));
  const flat = groups.flatMap((group) => group.options);
  const lastIndex = Math.max(flat.length - 1, 0);
  const currentIndex = Math.min(activeIndex, lastIndex);
  const active = flat[currentIndex];
  const move = (delta: number) => {
    const next = Math.min(Math.max(currentIndex + delta, 0), lastIndex);
    setActiveIndex(next);
    document.getElementById(optionDomId(listId, next))?.scrollIntoView({ block: "nearest" });
  };
  return (
    <DialogBody className="space-y-2 pb-4">
      <QuickJumpInput
        inputRef={inputRef}
        listId={listId}
        flatLength={flat.length}
        active={active}
        activeOptionId={active ? optionDomId(listId, currentIndex) : undefined}
        query={query}
        onQueryChange={(value) => {
          setQuery(value);
          setActiveIndex(0);
        }}
        onMove={move}
        onChoose={(option) => {
          if (option) onChoose(option);
        }}
      />
      {flat.length === 0 ? (
        <p role="status" className="px-3 py-6 text-center text-sm text-muted-foreground">
          {t(EMPTY_TEXT[reads])}
        </p>
      ) : (
        <div
          id={listId}
          role="listbox"
          aria-label={t("quickJump.title")}
          className="max-h-[min(24rem,55dvh)] space-y-2 overflow-y-auto"
        >
          <QuickJumpOptionsList
            listId={listId}
            groups={groups}
            flat={flat}
            active={active}
            onHover={setActiveIndex}
            onChoose={onChoose}
          />
        </div>
      )}
      <p className="hidden text-xs text-muted-foreground md:block">{t("quickJump.hint")}</p>
    </DialogBody>
  );
}

export function QuickJumpDialog({
  open,
  role,
  onClose,
  onSelect,
}: QuickJumpDialogProps): JSX.Element {
  const t = useTranslations("keyboard");
  const descriptionId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const selectedRef = useRef(false);

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
    >
      <DialogContent
        size="md"
        initialFocusRef={inputRef}
        aria-describedby={descriptionId}
        onCloseAutoFocus={(event) => {
          if (selectedRef.current) {
            selectedRef.current = false;
            event.preventDefault();
          }
        }}
      >
        <DialogHeader>
          <DialogTitle>{t("quickJump.title")}</DialogTitle>
          <DialogDescription id={descriptionId}>{t("quickJump.description")}</DialogDescription>
        </DialogHeader>
        <QuickJumpPanel
          role={role}
          inputRef={inputRef}
          onChoose={(option) => {
            selectedRef.current = true;
            onSelect(option);
          }}
        />
      </DialogContent>
    </Dialog>
  );
}
