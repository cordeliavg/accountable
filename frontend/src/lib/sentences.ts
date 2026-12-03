/**
 * The sentences for stage-change and status-change entries, written from their stored
 * data (R24, R26, R41), so the wording can be translated later.
 */
import { STATUS_NAMES, type StatusKey, stageName } from "./stages";

export interface EntryLike {
  kind: string;
  description: string | null;
  details: Record<string, unknown> | null;
  deal?: { name: string } | null;
  contact?: { name: string } | null;
}

function statusName(status: unknown): string {
  return typeof status === "string" && status in STATUS_NAMES ? STATUS_NAMES[status as StatusKey] : String(status ?? "");
}

/** The text of a timeline entry. `withSubject` adds the deal or contact name, for lists that mix records. */
export function entryText(entry: EntryLike, options: { withSubject?: boolean } = {}): string {
  const details = entry.details ?? {};
  if (entry.kind === "stage_change") {
    const from = details.from as string | null | undefined;
    const to = stageName(details.to as string);
    if (options.withSubject && entry.deal) {
      return from ? `${entry.deal.name} moved from ${stageName(from)} to ${to}` : `${entry.deal.name} created in ${to}`;
    }
    return from ? `Moved from ${stageName(from)} to ${to}` : `Created in ${to}`;
  }
  if (entry.kind === "status_change") {
    const who = options.withSubject && entry.contact ? `${entry.contact.name} became` : "Became";
    if (details.to === "customer" && details.deal_name) {
      return `${who} a customer: ${String(details.deal_name)} won`;
    }
    const subject = options.withSubject && entry.contact ? `${entry.contact.name}: status` : "Status";
    return `${subject} changed from ${statusName(details.from)} to ${statusName(details.to)}`;
  }
  return entry.description ?? "";
}

export const KIND_NAMES: Record<string, string> = {
  note: "Note",
  call: "Call",
  email: "Email",
  stage_change: "Stage change",
  status_change: "Status change",
};

export function isSystemEntry(kind: string): boolean {
  return kind === "stage_change" || kind === "status_change";
}
