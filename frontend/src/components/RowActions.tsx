import { Icon } from "./Icon";

/** Edit and Delete as icon buttons with labels for screen readers. */
export function RowActions({ name, onEdit, onDelete }: { name: string; onEdit: () => void; onDelete: () => void }) {
  return (
    <div className="actions">
      <button className="iconbtn" aria-label={`Edit ${name}`} title="Edit" onClick={onEdit}>
        <Icon name="edit" />
      </button>
      <button className="iconbtn danger" aria-label={`Delete ${name}`} title="Delete" onClick={onDelete}>
        <Icon name="delete" />
      </button>
    </div>
  );
}
