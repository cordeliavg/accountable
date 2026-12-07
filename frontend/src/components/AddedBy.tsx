/**
 * Who added a record and who last changed it, at the foot of its details (R49):
 * "Added by Ana Ruiz · Last changed by Luis Ortega". "Last changed by" is left out until someone
 * changes the record after it was added. The sample data says "From the sample data".
 */
import type { Who } from "../api/types";
import "./AddedBy.css";

type Stamped = Who & { created_at: string; updated_at: string };

export function addedByText(record: Stamped): string {
  const added = record.created_by ? `Added by ${record.created_by.name}` : "From the sample data";
  const changed = record.updated_by && record.updated_at !== record.created_at;
  return changed ? `${added} · Last changed by ${record.updated_by?.name}` : added;
}

export function AddedBy({ record }: { record: Stamped }) {
  return <p className="addedby">{addedByText(record)}</p>;
}

/** The name on a timeline entry, after its time: "Ana Ruiz", or "Sample data". */
export function addedByName(entry: Who): string {
  return entry.created_by?.name ?? "Sample data";
}
