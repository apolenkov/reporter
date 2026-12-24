import { type AdminSnapshot, ROLE_HOME_PATH } from "@weeklyreport/shared";

export const SETUP_STEPS = ["groups", "users", "products", "periods"] as const;
export type SetupStep = (typeof SETUP_STEPS)[number];

/** The steps of the first launch the installation has already passed. */
export function completedSteps(snapshot: AdminSnapshot): Readonly<Record<SetupStep, boolean>> {
  return {
    groups: snapshot.groups.some((group) => !group.archived),
    users: snapshot.users.some((user) => user.role === "lead" && user.isActive),
    products: snapshot.projects.some((product) => !product.archived),
    periods: snapshot.periods.length > 0,
  };
}

/** The first step still to be done; nothing once the first launch is over. */
export function openSetupStep(snapshot: AdminSnapshot): SetupStep | undefined {
  const done = completedSteps(snapshot);
  return SETUP_STEPS.find((step) => !done[step]);
}

/** The Admin section where the step is done. */
export function setupStepHref(step: SetupStep): string {
  return `${ROLE_HOME_PATH.admin}?tab=${step}`;
}
