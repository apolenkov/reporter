import type { CSSProperties, JSX } from "react";
export function Rail({
  tone,
  className,
}: {
  readonly tone: string;
  readonly className?: string | undefined;
}): JSX.Element {
  return (
    <span
      className={`min-h-5.5 self-stretch rounded-[0.125rem] bg-[var(--rail-tone)] ${className ?? ""}`}
      style={{ "--rail-tone": tone } as CSSProperties}
      aria-hidden="true"
    />
  );
}
