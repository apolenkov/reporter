import "@testing-library/jest-dom/vitest";

import { render, screen } from "@testing-library/react";
import { Alert, AlertDescription, AlertTitle } from "@weeklyreport/ui/components/ui/alert";
import { describe, expect, it } from "vitest";

describe("Alert roles", () => {
  it("announces a calm default alert as a status", () => {
    render(
      <Alert>
        <AlertTitle>Bounded result</AlertTitle>
        <AlertDescription>The answer uses the verified records.</AlertDescription>
      </Alert>,
    );

    const alert = screen.getByRole("status");
    expect(alert).toHaveAttribute("data-slot", "alert");
    expect(alert).toHaveTextContent("Bounded result");
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("announces the destructive variant as an alert", () => {
    render(
      <Alert variant="destructive">
        <AlertTitle>Request failed</AlertTitle>
        <AlertDescription>Try again.</AlertDescription>
      </Alert>,
    );

    expect(screen.getByRole("alert")).toHaveTextContent("Request failed");
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("keeps an explicit role override", () => {
    render(<Alert role="alert">Refusal</Alert>);

    expect(screen.getByRole("alert")).toHaveTextContent("Refusal");
  });
});
