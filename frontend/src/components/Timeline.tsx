/**
 * A timeline, newest first (R17-R19): notes, calls and emails with Edit and Delete,
 * and quieter stage-change and status-change entries.
 */
import { useState } from "react";
import { Link } from "react-router";
import { toast } from "sonner";
import { addedByName } from "./AddedBy";
import { Badge } from "./Badge";
import { Dialog } from "./Dialog";
import { Icon } from "./Icon";
import { StageDot } from "./StagePill";
import { ActivityForm } from "./forms/ActivityForm";
import { useDeleteActivity } from "../api/hooks";
import { errorMessage } from "../api/client";
import type { StageKey, TimelineEntry } from "../api/types";
import { formatDateTime, formatShortDate, todayIso } from "../lib/format";
import { KIND_NAMES, entryText, isSystemEntry } from "../lib/sentences";

export function EntryIcon({ entry }: { entry: Pick<TimelineEntry, "kind" | "details"> }) {
  if (entry.kind === "stage_change") {
    return (
      <span className="ai" aria-hidden="true">
        <StageDot stage={(entry.details?.to as StageKey) ?? "new"} />
      </span>
    );
  }
  const icon = entry.kind === "status_change" ? "star" : entry.kind;
  return (
    <span className="ai" aria-hidden="true">
      <Icon name={icon} />
    </span>
  );
}

export function FollowUpBadge({ entry, today = todayIso() }: { entry: TimelineEntry; today?: string }) {
  if (!entry.follow_up_date) return null;
  if (entry.follow_up_done) return <Badge tone="done">Follow-up done</Badge>;
  if (entry.follow_up_date < today) return <Badge tone="late">Overdue {formatShortDate(entry.follow_up_date)}</Badge>;
  return <Badge tone="soon">Due {formatShortDate(entry.follow_up_date)}</Badge>;
}

export function Timeline({
  entries,
  showDeal = false,
  empty = "Nothing logged yet.",
}: {
  entries: TimelineEntry[];
  /** On a contact's timeline, name the deal an entry was logged on. */
  showDeal?: boolean;
  empty?: string;
}) {
  const [editing, setEditing] = useState<TimelineEntry | null>(null);
  const [deleting, setDeleting] = useState<TimelineEntry | null>(null);
  const remove = useDeleteActivity();

  if (entries.length === 0) return <p className="emptyline">{empty}</p>;

  return (
    <>
      <ol className="timeline" aria-label="Timeline">
        {entries.map((entry) => {
          const system = isSystemEntry(entry.kind);
          return (
            <li key={entry.id} className={system ? "sys" : undefined}>
              <EntryIcon entry={entry} />
              <div className="body">
                <div className="text">
                  <span className="sr-only">{KIND_NAMES[entry.kind]}: </span>
                  {entryText(entry)}
                </div>
                <div className="when">
                  <span>
                    <time dateTime={entry.occurred_at}>{formatDateTime(entry.occurred_at)}</time> · {addedByName(entry)}
                  </span>
                  {showDeal && entry.deal && !system ? (
                    <span>
                      on <Link to={`/deals/${entry.deal.id}`}>{entry.deal.name}</Link>
                    </span>
                  ) : null}
                  <FollowUpBadge entry={entry} />
                </div>
              </div>
              {!system ? (
                <div className="actions">
                  <button
                    className="iconbtn"
                    aria-label={`Edit ${KIND_NAMES[entry.kind].toLowerCase()}`}
                    onClick={() => setEditing(entry)}
                  >
                    <Icon name="edit" />
                  </button>
                  <button
                    className="iconbtn danger"
                    aria-label={`Delete ${KIND_NAMES[entry.kind].toLowerCase()}`}
                    onClick={() => setDeleting(entry)}
                  >
                    <Icon name="delete" />
                  </button>
                </div>
              ) : null}
            </li>
          );
        })}
      </ol>
      <ActivityForm
        open={editing !== null}
        onOpenChange={(open) => !open && setEditing(null)}
        activity={editing ?? undefined}
      />
      <Dialog
        open={deleting !== null}
        onOpenChange={(open) => !open && setDeleting(null)}
        title={`Delete this ${deleting ? KIND_NAMES[deleting.kind].toLowerCase() : "activity"}?`}
        description={
          deleting?.description ? `“${deleting.description}”. This can't be undone.` : "This can't be undone."
        }
      >
        <div className="buttons">
          <button className="btn secondary" onClick={() => setDeleting(null)}>
            Cancel
          </button>
          <button
            className="btn danger"
            disabled={remove.isPending}
            onClick={async () => {
              if (!deleting) return;
              try {
                await remove.mutateAsync(deleting.id);
                toast.success(`Deleted the ${KIND_NAMES[deleting.kind].toLowerCase()}`);
                setDeleting(null);
              } catch (error) {
                toast.error(errorMessage(error));
              }
            }}
          >
            Delete
          </button>
        </div>
      </Dialog>
    </>
  );
}
