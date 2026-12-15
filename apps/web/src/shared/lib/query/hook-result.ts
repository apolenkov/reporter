/** Names the exact return type of a hook implementation without repeating its inferred shape. */
export type HookResult<THook extends (...args: never[]) => unknown> = THook extends (
  ...args: never[]
) => infer TResult
  ? TResult
  : never;
