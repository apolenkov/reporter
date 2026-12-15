/**
 * Rejects a promise with the exact caller-supplied reason, preserving non-Error
 * rejections (undefined, strings, plain objects, abort reasons) without coercion.
 */
export function rejectWith(reason: unknown): Promise<never> {
  return new Promise<never>((_resolve, reject) => {
    Reflect.apply(reject, undefined, [reason]);
  });
}

/**
 * Calls a function with intentionally statically-invalid arguments, so runtime
 * input guards can be exercised without weakening the production types.
 */
export function callUnchecked<TResult>(
  fn: (...args: never[]) => TResult,
  thisArg: unknown,
  args: readonly unknown[],
): TResult {
  return Reflect.apply(fn, thisArg, args) as TResult;
}
