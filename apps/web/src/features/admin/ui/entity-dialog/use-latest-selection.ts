import { useState } from "react";

import { useTranslations } from "../../../../i18n/provider";

export interface LatestSelection {
  readonly asking: boolean;
  readonly loading: boolean;
  readonly failure: string | undefined;
  readonly choose: () => void;
  readonly confirm: () => void;
  readonly cancel: () => void;
}

function useLatestLoad(onShowLatest?: () => Promise<void> | void) {
  const t = useTranslations("adminCore");
  const [loading, setLoading] = useState(false);
  const [failure, setFailure] = useState<string | undefined>();

  async function load(): Promise<void> {
    if (!onShowLatest) return;
    setLoading(true);
    setFailure(undefined);
    try {
      await onShowLatest();
    } catch {
      setFailure(t("shell.showLatestFailed"));
    } finally {
      setLoading(false);
    }
  }

  return { loading, failure, load };
}

export function useLatestSelection(
  isDirty: boolean,
  onShowLatest?: () => Promise<void> | void,
): LatestSelection {
  const [asking, setAsking] = useState(false);
  const { loading, failure, load } = useLatestLoad(onShowLatest);

  return {
    asking,
    loading,
    failure,
    choose: () => {
      if (loading) return;
      if (isDirty) {
        setAsking(true);
        return;
      }
      void load();
    },
    confirm: () => {
      setAsking(false);
      void load();
    },
    cancel: () => {
      setAsking(false);
    },
  };
}
