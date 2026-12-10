/**
 * A change the Copilot proposes, written by the app (R61): what it is, the record, each field's
 * current and new value, and what the rules do too. Nothing changes until "Confirm".
 */
import type { CopilotField } from "../api/types";
import { Icon } from "../components/Icon";
import { RecordLink } from "./RecordLink";
import type { CardItem } from "./useConversation";

function Field({ field }: { field: CopilotField }) {
  const value = field.mono ? "mono" : undefined;
  return (
    <div className="change-field">
      <dt>{field.label}</dt>
      <dd>
        {field.from !== null && (
          <>
            <span className={value}>{field.from}</span>
            <span className="change-arrow" aria-label="changes to">
              {" → "}
            </span>
          </>
        )}
        <span className={value}>{field.to}</span>
      </dd>
    </div>
  );
}

function Settled({ item }: { item: CardItem }) {
  if (item.state === "done")
    return (
      <p className="change-settled done">
        <Icon name="check" /> Done
      </p>
    );
  if (item.state === "cancelled")
    return (
      <p className="change-settled">
        <Icon name="close" /> Cancelled
      </p>
    );
  const message = item.state === "failed" ? `Couldn't save: ${item.message}` : item.message;
  return (
    <p className="change-settled failed" role="alert">
      <Icon name="close" /> {message}
    </p>
  );
}

export function ChangeCard({
  item,
  onConfirm,
  onCancel,
}: {
  item: CardItem;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const { card } = item;
  const open = item.state === "waiting" || item.state === "saving";
  return (
    <div className="change-card" role="group" aria-label={card.summary}>
      <div className="change-head">
        <strong>{card.title}</strong>
        {card.record && <RecordLink record={card.record} />}
      </div>
      <dl className="change-fields">
        {card.fields.map((field) => (
          <Field key={field.label} field={field} />
        ))}
      </dl>
      {card.notes.length > 0 && (
        <ul className="notes">
          {card.notes.map((note) => (
            <li key={note}>{note}</li>
          ))}
        </ul>
      )}
      {open ? (
        <div className="change-actions">
          <button type="button" className="btn" disabled={item.state === "saving"} onClick={onConfirm}>
            {item.state === "saving" ? "Saving…" : "Confirm"}
          </button>
          <button type="button" className="btn secondary" disabled={item.state === "saving"} onClick={onCancel}>
            Cancel
          </button>
        </div>
      ) : (
        <Settled item={item} />
      )}
    </div>
  );
}
