import { addedByName } from "../../components/AddedBy";
import { EntryIcon } from "../../components/Timeline";
import type { TimelineEntry } from "../../api/types";
import { formatDateTime, formatWhen } from "../../lib/format";
import { entryText, isSystemEntry } from "../../lib/sentences";

/** The last 10 timeline entries of any kind (R38), each with who added it after its time (R49).
 * System entries are in muted text. */
export function RecentActivity({ entries }: { entries: TimelineEntry[] }) {
  return (
    <section className="panel" aria-labelledby="act-title">
      <div className="ph">
        <h2 id="act-title">Recent activity</h2>
      </div>
      {entries.length === 0 ? (
        <p className="emptyline">Nothing yet. Notes, calls, emails and stage changes show here.</p>
      ) : (
        <ul className="list act" aria-label="Recent activity">
          {entries.map((e) => {
            const system = isSystemEntry(e.kind);
            const about = !system ? [e.deal?.name, e.contact?.name].filter(Boolean).join(" · ") : "";
            return (
              <li key={e.id} className={system ? "sys" : undefined}>
                <EntryIcon entry={e} />
                <div className="lt">
                  <b>{entryText(e, { withSubject: true })}</b>
                  {about ? <span>{about}</span> : null}
                </div>
                <span className="when">
                  <time dateTime={e.occurred_at} title={formatDateTime(e.occurred_at)}>
                    {formatWhen(e.occurred_at)}
                  </time>{" "}
                  · {addedByName(e)}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
