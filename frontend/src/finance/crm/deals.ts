/**
 * What the books screens in src/finance need of a deal's stages, from this app's own (lib/stages.ts),
 * under the course's names.
 */
import { OPEN_STAGES, STAGE_NAMES, STAGE_ORDER, type StageKey } from "../../lib/stages";

export const STAGES: StageKey[] = STAGE_ORDER;
export { OPEN_STAGES, STAGE_NAMES };

export function isOpen(stage: StageKey): boolean {
  return OPEN_STAGES.includes(stage);
}
