// @vitest-environment jsdom

import { dehydrate, type DehydratedState, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { JSX } from "react";
import { expect, it } from "vitest";

import { makeQueryClient } from "../../lib/query/query-client";
import { ServerQueryBoundary } from "./server-query-boundary";

function documentState(): DehydratedState {
  const server = makeQueryClient();
  server.setQueryData([["auth", "me"]], { userId: "user-a" });
  return dehydrate(server);
}

it("keeps typed text when a link opens the same page without server queries", async () => {
  const user = userEvent.setup();
  const browser = makeQueryClient();
  const fromDocument = documentState();
  const page = (state: DehydratedState | null): JSX.Element => (
    <QueryClientProvider client={browser}>
      <ServerQueryBoundary state={state} ownerUserId={state ? "user-a" : null}>
        <input aria-label="Risk" />
      </ServerQueryBoundary>
    </QueryClientProvider>
  );
  const { rerender } = render(page(fromDocument));
  const field = screen.getByRole("textbox", { name: "Risk" });
  await user.type(field, "Unsaved risk");

  rerender(page(null));
  expect(screen.getByRole("textbox", { name: "Risk" })).toBe(field);
  rerender(page(fromDocument));
  expect(field).toHaveValue("Unsaved risk");
  expect(field).toHaveFocus();
});
