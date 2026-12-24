"use client";

import { Alert, AlertDescription, AlertTitle } from "@weeklyreport/ui/components/ui/alert";
import { Button } from "@weeklyreport/ui/components/ui/button";
import {
  Component,
  createElement,
  type ErrorInfo,
  Fragment,
  type JSX,
  type ReactNode,
} from "react";
import { toast } from "sonner";

import { type AppTranslator, useTranslations } from "../../../i18n/provider";

type Props = Readonly<{ children: ReactNode; fallback?: ReactNode }>;
type BoundaryProps = Props & Readonly<{ t: AppTranslator<"site"> }>;
interface State {
  hasError: boolean;
}

// A class is required here by the framework: React calls getDerivedStateFromError and
// componentDidCatch on class components only, so catching children's render failures is
// impossible with hooks alone, and no installed dependency offers a function boundary.
class QueryErrorBoundaryInner extends Component<BoundaryProps, State> {
  override state: State = { hasError: false };

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  override componentDidCatch(error: Error, info: ErrorInfo): void {
    // Never surface the raw exception text — a generic message keeps internals
    // out of user copy; the error still reaches the console for diagnostics.
    toast.error(this.props.t("errors.boundaryToast"));
    console.error("[QueryErrorBoundary]", error, info.componentStack);
  }

  private reset = (): void => {
    this.setState({ hasError: false });
  };

  override render(): ReactNode {
    if (this.state.hasError) {
      const { t } = this.props;
      return createElement(
        Fragment,
        null,
        this.props.fallback ?? (
          <div className="flex min-h-svh items-center justify-center p-6">
            <Alert variant="destructive" className="max-w-md">
              <AlertTitle>{t("errors.boundaryTitle")}</AlertTitle>
              <AlertDescription>
                {t("errors.boundaryDescription")}
                <Button type="button" variant="outline" onClick={this.reset} className="mt-3">
                  {t("errors.tryAgain")}
                </Button>
              </AlertDescription>
            </Alert>
          </div>
        ),
      );
    }
    return createElement(Fragment, null, this.props.children);
  }
}

export function QueryErrorBoundary({ children, fallback }: Props): JSX.Element {
  const t = useTranslations("site");
  return (
    <QueryErrorBoundaryInner t={t} fallback={fallback}>
      {children}
    </QueryErrorBoundaryInner>
  );
}
