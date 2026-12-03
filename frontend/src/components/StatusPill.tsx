import { STATUS_NAMES, type StatusKey } from "../lib/stages";

export function StatusPill({ status }: { status: StatusKey }) {
  return <span className={`pill status-${status}`}>{STATUS_NAMES[status]}</span>;
}
