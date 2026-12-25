import type { QueryClient } from "@tanstack/react-query";

import { rememberSignedIn } from "../navigation/return-to";
import { runAloneAmongTabs } from "./session-continuity/renewal-tabs";
import { beginSessionTransition } from "./session-transition";

export const LOGOUT_PATH = "/auth/logout";

// A renewal under way must answer first: its fresh cookie would outlive the sign-out.
function requestLogout(): Promise<Response> {
  return runAloneAmongTabs(() => fetch(LOGOUT_PATH, { method: "POST", credentials: "include" }));
}

// Stop active queries before the server changes identity. The tRPC transition
// link holds any new operations until this navigation succeeds or rolls back.
export function logoutThenRedirect(
  queryClient: QueryClient,
  href: string,
  onStay: () => void,
): boolean {
  const transition = beginSessionTransition();
  if (transition === null) return false;

  const stay = () => {
    transition.finish();
    void queryClient.refetchQueries({ type: "active" }).catch(() => undefined);
    onStay();
  };

  void queryClient
    .cancelQueries()
    .then(requestLogout)
    .then((response) => {
      if (response.ok) {
        rememberSignedIn(false);
        window.location.href = href;
      } else {
        throw new Error("Logout request was rejected");
      }
    })
    .catch(stay);

  return true;
}
