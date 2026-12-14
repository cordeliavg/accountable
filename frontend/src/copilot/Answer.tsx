/**
 * An answer as plain text with its line breaks, never HTML or Markdown (R62), then what it's
 * based on (R60) and the model that wrote it.
 */
import { useState } from "react";
import type { CopilotRecord } from "../api/types";
import { StageDot } from "../components/StagePill";
import type { AnswerView } from "./useConversation";
import { RecordLink } from "./RecordLink";

const SHOWN = 10;
const KINDS: Record<CopilotRecord["kind"], string> = {
  organization: "Organization",
  contact: "Contact",
  deal: "Deal",
  product: "Product",
  quote: "Quote",
  invoice: "Invoice",
  bill: "Bill",
};

function BasedOn({ records }: { records: CopilotRecord[] }) {
  const [all, setAll] = useState(false);
  const shown = all ? records : records.slice(0, SHOWN);
  const more = records.length - shown.length;
  return (
    <div className="copilot-based-on">
      <h3>Based on</h3>
      <ul>
        {shown.map((record) => (
          <li key={`${record.kind}:${record.id}`}>
            {record.stage && <StageDot stage={record.stage} />}
            <RecordLink record={record} />
            <span className="muted"> {[KINDS[record.kind], record.line].filter(Boolean).join(" · ")}</span>
          </li>
        ))}
      </ul>
      {more > 0 && (
        <button type="button" className="linkbtn" onClick={() => setAll(true)}>
          and {more} more
        </button>
      )}
    </div>
  );
}

export function Answer({ answer }: { answer: AnswerView }) {
  return (
    <div className="copilot-answer">
      <p className="copilot-text">{answer.text}</p>
      {answer.based_on.length > 0 && <BasedOn records={answer.based_on} />}
      {!answer.looked_up && <p className="copilot-meta">No records were looked up for this answer.</p>}
      <p className="copilot-meta">Answered by {answer.model}</p>
    </div>
  );
}
