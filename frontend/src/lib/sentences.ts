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
  return typeof status === "string" && status in STATUS_NAMES
    ? STATUS_NAMES[status as StatusKey]
    : String(status ?? "");
}

function stageChangeText(entry: EntryLike, details: Record<string, unknown>, withSubject: boolean): string {
  const from = details.from as string | null | undefined;
  const to = stageName(details.to as string);
  if (withSubject && entry.deal) {
    return from ? `${entry.deal.name} moved from ${stageName(from)} to ${to}` : `${entry.deal.name} created in ${to}`;
  }
  return from ? `Moved from ${stageName(from)} to ${to}` : `Created in ${to}`;
}

function statusChangeText(entry: EntryLike, details: Record<string, unknown>, withSubject: boolean): string {
  const contact = withSubject ? entry.contact : null;
  if (details.to === "customer" && details.deal_name) {
    return `${contact ? `${contact.name} became` : "Became"} a customer: ${String(details.deal_name)} won`;
  }
  const subject = contact ? `${contact.name}: status` : "Status";
  return `${subject} changed from ${statusName(details.from)} to ${statusName(details.to)}`;
}

/** The text of a timeline entry. `withSubject` adds the deal or contact name, for lists that mix records. */
export function entryText(entry: EntryLike, options: { withSubject?: boolean } = {}): string {
  const details = entry.details ?? {};
  const withSubject = options.withSubject ?? false;
  if (entry.kind === "stage_change") return stageChangeText(entry, details, withSubject);
  if (entry.kind === "status_change") return statusChangeText(entry, details, withSubject);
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
