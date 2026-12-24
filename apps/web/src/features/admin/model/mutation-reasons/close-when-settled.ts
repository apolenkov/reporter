import { isRecordChangedError } from "../../../../shared/lib/trpc/trpc";

// A confirmation window stays until the server answers and keeps the reason of a
// refusal. A changed record closes it: Retry would send the same old version.
export function closeWhenSettled(close: () => void): {
  readonly onSuccess: () => void;
  readonly onError: (error: unknown) => void;
} {
  return {
    onSuccess: close,
    onError: (error) => {
      if (isRecordChangedError(error)) close();
    },
  };
}
