import { Button } from "@weeklyreport/ui/components/ui/button";
import { EmptyState } from "@weeklyreport/ui/components/ui/data/states";
import Link from "next/link";
import { type JSX, useContext } from "react";

import { useTranslations } from "../../../../i18n/provider";
import { OpenSetupStepContext } from "../../../hooks/query/use-open-setup-step";
import { type SetupStep, setupStepHref } from "../../../model/setup-steps";
import { PlusIcon } from "../../icons/action-icons";

interface SetupEmptyStateProps {
  readonly title: string;
  /** Earlier steps of the first launch a record of this list depends on. */
  readonly needs?: readonly SetupStep[];
  readonly addLabel: string;
  readonly onAdd: () => void;
  readonly testId?: string;
}

/**
 * An empty Admin list: the button adds the first record or leads to the step it waits for.
 * Neither is offered while the open step is unknown.
 */
export function SetupEmptyState(props: SetupEmptyStateProps): JSX.Element {
  const common = useTranslations("common");
  const open = useContext(OpenSetupStepContext);
  const blocker = props.needs?.find((step) => step === open);
  const action = blocker ? (
    <Button asChild size="touch">
      <Link href={setupStepHref(blocker)}>{common(`setupSteps.${blocker}`)}</Link>
    </Button>
  ) : (
    <Button type="button" size="touch" onClick={props.onAdd}>
      <PlusIcon />
      {props.addLabel}
    </Button>
  );
  return (
    <EmptyState
      title={props.title}
      action={open === null ? undefined : action}
      data-testid={props.testId}
    />
  );
}
