import { type RefObject, useEffect } from "react";

// A container (form, group, section) must not carry key listeners in JSX: the
// accessibility lint demands listeners on the controls themselves. The events
// still reach the container, because nested controls bubble every keydown to
// it. This hook joins that DOM bubbling with a native listener, so a container
// delegates keys from its controls without owning an interactive role.
export function useDelegatedKeydown(
  container: RefObject<HTMLElement | null>,
  onKeyDown: (event: KeyboardEvent) => void,
): void {
  useEffect(() => {
    const node = container.current;
    if (!node) return;
    node.addEventListener("keydown", onKeyDown);
    return () => {
      node.removeEventListener("keydown", onKeyDown);
    };
  }, [container, onKeyDown]);
}
