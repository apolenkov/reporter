import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { WholeWords } from "./whole-words";

describe("WholeWords", () => {
  it("keeps spaces inside one text node for a multi-word accessible name", () => {
    render(
      <button type="button">
        <WholeWords text="Каталог товаров" />
      </button>,
    );
    const button = screen.getByRole("button", { name: "Каталог товаров" });
    expect(button.childNodes).toHaveLength(1);
    expect(button.firstChild?.textContent).toBe("Каталог товаров");
  });

  it("wraps only words that can be wider than a column", () => {
    render(
      <p data-testid="title">
        <WholeWords text="Платформа интернет-банка и документооборот" />
      </p>,
    );

    expect(screen.getByTestId("title").textContent).toBe(
      "Платформа интернет-банка и документооборот",
    );
    expect(
      [...screen.getByTestId("title").querySelectorAll(".whole-word")].map((w) => w.textContent),
    ).toEqual(["интернет-банка", "документооборот"]);
  });
});
