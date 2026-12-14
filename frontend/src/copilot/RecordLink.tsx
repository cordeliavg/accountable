import { Link } from "react-router";
import type { CopilotRecord } from "../api/types";

const PATHS: Record<CopilotRecord["kind"], string> = {
  organization: "/organizations",
  contact: "/contacts",
  deal: "/deals",
  product: "/products",
  quote: "/quotes",
  invoice: "/invoices",
  bill: "/bills",
};

/** A link to a record's page in Accountable: the only links the panel shows (R60, R63). */
export function recordPath(record: { kind: CopilotRecord["kind"]; id: number }): string {
  return `${PATHS[record.kind]}/${record.id}`;
}

export function RecordLink({ record }: { record: { kind: CopilotRecord["kind"]; id: number; name: string } }) {
  return (
    <Link className="copilot-link" to={recordPath(record)}>
      {record.name}
    </Link>
  );
}
