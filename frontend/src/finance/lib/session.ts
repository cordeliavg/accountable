/**
 * The session, as the course's screens ask after it: only to tell whether the session a message
 * belongs to is still going (lib/notify.ts), so a save whose answer comes after sign-out never
 * shows its message to whoever signs in next (R46).
 */
import { sessionNumber } from "../../api/client";

/** Which session is going: it changes each time one ends. */
export function currentSession(): number {
  return sessionNumber();
}
