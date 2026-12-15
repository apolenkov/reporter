import type { JSX } from "react"; // Visual lives entirely in `.pulse-bg` / pulse.css (static gradient + dots).
export function PulseBackground(): JSX.Element {
  return (
    <div className="pulse-bg" aria-hidden="true">
      <div className="pulse-bg-dots" />
    </div>
  );
}
