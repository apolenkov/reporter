import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { PersonName } from "./person-name";

describe("PersonName", () => {
  it("keeps a double surname inside one unbroken word", () => {
    render(
      <p data-testid="name">
        <PersonName name="Анна Петрова-Васенкова" />
      </p>,
    );

    expect(
      [...screen.getByTestId("name").querySelectorAll(".name-whole")].map((w) => w.textContent),
    ).toEqual(["Петрова-Васенкова"]);
  });

  it("returns the compared string untouched", () => {
    render(
      <p data-testid="name">
        <PersonName name="Иван-Пётр Фамусов-Лесной" />
      </p>,
    );

    expect(screen.getByTestId("name").textContent).toBe("Иван-Пётр Фамусов-Лесной");
  });

  it("adds no markup to a name without a hyphen", () => {
    render(
      <p data-testid="name">
        <PersonName name="Мария К." />
      </p>,
    );

    expect(screen.getByTestId("name").querySelectorAll(".name-whole")).toHaveLength(0);
    expect(screen.getByTestId("name").textContent).toBe("Мария К.");
  });
});
