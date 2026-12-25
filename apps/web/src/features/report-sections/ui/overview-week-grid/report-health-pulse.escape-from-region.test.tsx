import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import type { ReportHealthUnit } from "../../model/lead-submit-readiness/report-health-pulse";
import { ReportHealthDetail } from "./report-health-pulse";

const unit: ReportHealthUnit = {
  key: "p1",
  name: "Payments",
  kind: "product",
  status: "blocked",
  unbackedMark: null,
  stages: [],
  missingStages: [],
  risks: [],
  historical: false,
};

describe("ReportHealthDetail keyboard", () => {
  it("closes when the focused region itself hears Escape", () => {
    const onClose = vi.fn();
    render(<ReportHealthDetail unit={unit} panelId="health-detail" onClose={onClose} />);
    const region = screen.getByRole("region", { name: "Status for Payments" });
    region.focus();
    fireEvent.keyDown(region, { key: "Escape" });
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("hears Escape from a control inside and keeps it away from the page", () => {
    const onClose = vi.fn();
    const seenByPage = vi.fn();
    render(<ReportHealthDetail unit={unit} panelId="health-detail" onClose={onClose} />);
    document.body.addEventListener("keydown", seenByPage);
    try {
      fireEvent.keyDown(screen.getByRole("button", { name: "Close status" }), { key: "Escape" });
    } finally {
      document.body.removeEventListener("keydown", seenByPage);
    }
    expect(onClose).toHaveBeenCalledOnce();
    expect(seenByPage).not.toHaveBeenCalled();
  });

  it("leaves other keys and keys pressed outside the region to the rest of the page", () => {
    const onClose = vi.fn();
    render(<ReportHealthDetail unit={unit} panelId="health-detail" onClose={onClose} />);
    const region = screen.getByRole("region", { name: "Status for Payments" });
    fireEvent.keyDown(region, { key: "Enter" });
    const outside = document.createElement("p");
    document.body.append(outside);
    fireEvent.keyDown(outside, { key: "Escape" });
    expect(onClose).not.toHaveBeenCalled();
  });
});
