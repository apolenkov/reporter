import type { JSX } from "react";

import { useTranslations } from "../../../i18n/provider";
import type { QuickJumpGroup, QuickJumpOption } from "../model/quick-jump-model";

export function optionDomId(listId: string, index: number): string {
  return `${listId}-option-${String(index)}`;
}

interface OptionItemProps {
  readonly domId: string;
  readonly option: QuickJumpOption;
  readonly selected: boolean;
  readonly onHover: () => void;
  readonly onChoose: (option: QuickJumpOption) => void;
}

function optionClass(selected: boolean): string {
  return `flex min-h-11 cursor-pointer flex-wrap items-baseline justify-between gap-2 rounded-md px-2 py-1.5 text-sm ${
    selected
      ? "bg-[var(--color-toggle-active)] text-primary-foreground"
      : "hover:bg-[var(--color-muted)]"
  }`;
}

function OptionText({ option, selected }: Pick<OptionItemProps, "option" | "selected">) {
  return (
    <>
      <span className="min-w-0 break-words">{option.label}</span>
      {option.detail ? (
        <span className={`min-w-0 break-words text-xs ${selected ? "" : "text-muted-foreground"}`}>
          {option.detail}
        </span>
      ) : null}
    </>
  );
}

function OptionItem({ domId, option, selected, onHover, onChoose }: OptionItemProps) {
  return (
    <li
      id={domId}
      role="option"
      aria-selected={selected}
      data-active={selected ? "true" : undefined}
      className={optionClass(selected)}
      onMouseDown={(event) => {
        event.preventDefault();
      }}
      onMouseMove={onHover}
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
      <OptionText option={option} selected={selected} />
    </li>
  );
}

interface OptionsListProps {
  readonly listId: string;
  readonly groups: readonly QuickJumpGroup[];
  readonly flat: readonly QuickJumpOption[];
  readonly active: QuickJumpOption | undefined;
  readonly onHover: (index: number) => void;
  readonly onChoose: (option: QuickJumpOption) => void;
}

interface OptionGroupProps extends Omit<OptionsListProps, "groups" | "flat"> {
  readonly group: QuickJumpGroup;
  readonly optionIndex: ReadonlyMap<string, number>;
}

function OptionGroup({ group, optionIndex, listId, active, onHover, onChoose }: OptionGroupProps) {
  return (
    <ul role="presentation" className="space-y-0.5">
      {group.options.map((option) => {
        const index = optionIndex.get(option.id) ?? 0;
        return (
          <OptionItem
            key={option.id}
            domId={optionDomId(listId, index)}
            option={option}
            selected={option.id === active?.id}
            onHover={() => {
              onHover(index);
            }}
            onChoose={onChoose}
          />
        );
      })}
    </ul>
  );
}

export function QuickJumpOptionsList({ groups, flat, ...shared }: OptionsListProps): JSX.Element {
  const t = useTranslations("keyboard");
  const optionIndex = new Map(flat.map((option, index) => [option.id, index]));
  const { listId } = shared;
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
          <OptionGroup {...shared} group={group} optionIndex={optionIndex} />
        </div>
      ))}
    </>
  );
}
