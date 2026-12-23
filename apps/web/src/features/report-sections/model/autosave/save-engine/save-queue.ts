import { captureAutosaveRequest, type SaveRecoveryHandle } from "../autosave-recovery";
import type { AutosaveRequest } from "../autosave-types";

export function registerDispatch(
  owners: { readonly inFlight: Set<AutosaveRequest>; readonly recovery: SaveRecoveryHandle },
  request: AutosaveRequest,
): AutosaveRequest {
  const dispatched = captureAutosaveRequest(request);
  owners.inFlight.add(dispatched);
  owners.recovery.start(dispatched);
  return dispatched;
}
