"use client";

import { Button } from "@weeklyreport/ui/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@weeklyreport/ui/components/ui/dropdown-menu";
import { Ellipsis } from "lucide-react";
import {
  type ComponentProps,
  createContext,
  type JSX,
  type ReactNode,
  use,
  useRef,
  useState,
} from "react";

import { MENU_ITEM_CLASS } from "../status-overview-inline-item-editor/status-overview-item-actions";

type MenuAct = (opener: HTMLButtonElement | null) => void;

interface MenuRun {
  readonly portalContainer: HTMLElement | null;
  readonly choose: (act: MenuAct) => void;
  /** Runs the chosen line once the menu is gone; its list calls this on close. */
  readonly finish: (event: Event) => void;
}

const PhoneMenuRun = createContext<MenuRun>({
  portalContainer: null,
  choose: () => undefined,
  finish: () => undefined,
});

function useMenuRun() {
  const opener = useRef<HTMLButtonElement>(null);
  const chosen = useRef<MenuAct | null>(null);
  const choose = (act: MenuAct) => {
    chosen.current = act;
  };
  const finish = (event: Event) => {
    const act = chosen.current;
    chosen.current = null;
    if (!act) return;
    event.preventDefault();
    opener.current?.focus();
    act(opener.current);
  };
  const [portalContainer, setPortalContainer] = useState<HTMLElement | null>(null);
  const onOpenChange = (open: boolean) => {
    if (open) {
      const region = opener.current?.closest<HTMLElement>('main, dialog, [role="dialog"]');
      setPortalContainer(region ?? null);
    }
  };
  return [opener, { choose, finish, portalContainer }, onOpenChange] as const;
}

type PhoneMenuProps = Omit<ComponentProps<typeof Button>, "ref" | "children"> & {
  readonly children: ReactNode;
};

/**
 * The one control of a phone row: everything that can be done with it is
 * behind three dots. A chosen line runs after the button has the focus again,
 * so a window opened by the line returns the focus to that button.
 */
export function PhoneMenu({ children, ...trigger }: PhoneMenuProps): JSX.Element {
  const [opener, run, onOpenChange] = useMenuRun();
  return (
    <DropdownMenu modal={false} onOpenChange={onOpenChange}>
      <DropdownMenuTrigger asChild>
        <Button
          variant="bare"
          type="button"
          className="-mr-2 inline-flex size-11 shrink-0 items-center justify-center rounded-md text-foreground"
          {...trigger}
          ref={opener}
        >
          <Ellipsis aria-hidden="true" className="size-5" />
        </Button>
      </DropdownMenuTrigger>
      <PhoneMenuRun value={run}>{children}</PhoneMenuRun>
    </DropdownMenu>
  );
}

export function PhoneMenuList({ children }: { readonly children: ReactNode }): JSX.Element {
  const { finish, portalContainer } = use(PhoneMenuRun);
  return (
    <DropdownMenuContent
      portalContainer={portalContainer}
      align="end"
      collisionPadding={8}
      // With large text a line wraps instead of leaving the screen.
      className="max-w-[calc(100vw-1rem)]"
      onCloseAutoFocus={finish}
    >
      {children}
    </DropdownMenuContent>
  );
}

interface PhoneMenuItemProps {
  readonly act: MenuAct;
  readonly destructive?: boolean;
  readonly children: ReactNode;
}

export function PhoneMenuItem(props: PhoneMenuItemProps): JSX.Element {
  const { choose } = use(PhoneMenuRun);
  return (
    <DropdownMenuItem
      className={MENU_ITEM_CLASS}
      variant={props.destructive ? "destructive" : "default"}
      onSelect={() => {
        choose(props.act);
      }}
    >
      {props.children}
    </DropdownMenuItem>
  );
}
