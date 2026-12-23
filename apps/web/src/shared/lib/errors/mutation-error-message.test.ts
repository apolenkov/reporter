import { TRPCClientError } from "@trpc/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { mutationErrorMessage } from "./mutation-error-message";

describe("mutationErrorMessage", () => {
  afterEach(() => vi.unstubAllGlobals());

  it.each([
    ["a lost connection", new TypeError("Failed to fetch")],
    [
      "a proxy page instead of JSON",
      TRPCClientError.from(new SyntaxError("Unexpected token '<', \"<html>\" is not valid JSON")),
    ],
  ])("names the action and the unreachable server in Russian for %s", (_, error) => {
    expect(mutationErrorMessage(error, "Не удалось опубликовать период")).toBe(
      "Не удалось опубликовать период. Сервер временно недоступен. Попробуйте через минуту.",
    );
  });

  it("replaces the advice of the action text with the advice of the server notice", () => {
    expect(
      mutationErrorMessage(
        new TypeError("Failed to fetch"),
        "Не удалось отправить. Проверьте соединение и попробуйте снова.",
      ),
    ).toBe("Не удалось отправить. Сервер временно недоступен. Попробуйте через минуту.");
  });

  it("reads the request error that a write port wrapped", () => {
    const wrapped = (cause: Error) => new Error("Не удалось сохранить.", { cause });
    expect(mutationErrorMessage(wrapped(new TypeError("Failed to fetch")), "Не отозвано")).toBe(
      "Не отозвано. Сервер временно недоступен. Попробуйте через минуту.",
    );
    expect(mutationErrorMessage(wrapped(new Error("Unexpected error")), "Не отозвано")).toBe(
      "Не отозвано",
    );
    expect(mutationErrorMessage(wrapped(new Error("Report is published.")), "Не отозвано")).toBe(
      "Report is published.",
    );
  });

  it.each(["Unable to transform response from server", "Missing result"])(
    "hides the client library's words for a foreign answer: %s",
    (message) => {
      expect(mutationErrorMessage(TRPCClientError.from(new Error(message)), "Не сохранено")).toBe(
        "Не сохранено. Сервер временно недоступен. Попробуйте через минуту.",
      );
    },
  );

  it("answers in the language the reader chose", () => {
    vi.stubGlobal("document", { cookie: "NEXT_LOCALE=en" });
    expect(mutationErrorMessage(new TypeError("Failed to fetch"), "Failed to publish period")).toBe(
      "Failed to publish period. The server is temporarily unavailable. Try again in a minute.",
    );
  });

  it("preserves a domain or server message", () => {
    expect(mutationErrorMessage(new Error("Forbidden"), "Failed to publish period")).toBe(
      "Forbidden",
    );
  });

  it("names the action for a raw Zod issues payload", () => {
    const zodIssues = JSON.stringify([
      {
        code: "too_big",
        maximum: 200,
        path: ["name"],
        message: "String must contain at most 200 character(s)",
      },
    ]);
    expect(mutationErrorMessage(new Error(zodIssues), "Failed to save activity")).toBe(
      "Failed to save activity",
    );
  });

  it("names the action for an internal server error with a technical message", () => {
    const prismaLeak = "PrismaClientKnownRequestError: The record to find does not exist. (P2025)";
    const error = new TRPCClientError<never>(prismaLeak);
    Object.defineProperty(error, "data", {
      value: { httpStatus: 500, code: "INTERNAL_SERVER_ERROR" },
      configurable: true,
    });
    expect(mutationErrorMessage(error, "Failed to add comment")).toBe("Failed to add comment");
  });
});
