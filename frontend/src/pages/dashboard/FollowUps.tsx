import { useState } from "react";
import { Link } from "react-router";
import { toast } from "sonner";
import { Badge } from "../../components/Badge";
import { useMarkDone } from "../../api/hooks";
import { errorMessage } from "../../api/client";
import type { FollowUp } from "../../api/types";
import { formatShortDate } from "../../lib/format";

export const FIRST_FOLLOW_UPS = 8;

function Item({ item }: { item: FollowUp }) {
  const markDone = useMarkDone();
  const where = item.deal ? (
    <Link to={`/deals/${item.deal.id}`}>{item.deal.name}</Link>
  ) : item.contact ? (
    <Link to={`/contacts/${item.contact.id}`}>{item.contact.name}</Link>
  ) : null;
  return (
    <li>
      <input
        type="checkbox"
        className="check"
        aria-label={`Mark done: ${item.description ?? "follow-up"}`}
        disabled={markDone.isPending}
        onChange={async (e) => {
          const box = e.currentTarget;
          try {
            await markDone.mutateAsync({ id: item.id, done: true });
            toast.success("Marked done");
          } catch (error) {
            box.checked = false;
            toast.error(errorMessage(error));
          }
        }}
      />
      <div className="lt">
        <b>{item.description}</b>
        <span>{where}</span>
      </div>
      {item.overdue ? (
        <Badge tone="late">Overdue {formatShortDate(item.follow_up_date)}</Badge>
      ) : (
        <Badge tone="soon">Due {formatShortDate(item.follow_up_date)}</Badge>
      )}
    </li>
  );
}

/** Follow-ups not yet done, overdue first, then by date (R22, R38). The first 8, then "Show all". */
export function FollowUps({ items }: { items: FollowUp[] }) {
  const [all, setAll] = useState(false);
  const shown = all ? items : items.slice(0, FIRST_FOLLOW_UPS);
  const overdue = shown.filter((i) => i.overdue);
  const upcoming = shown.filter((i) => !i.overdue);
  return (
    <section className="panel" aria-labelledby="fu-title">
      <div className="ph">
        <h2 id="fu-title">Follow-ups</h2>
        {items.length > FIRST_FOLLOW_UPS ? (
          <button className="linkbtn" aria-expanded={all} onClick={() => setAll(!all)}>
            {all ? "Show fewer" : `Show all (${items.length})`}
          </button>
        ) : null}
      </div>
      {items.length === 0 ? (
        <p className="emptyline">No follow-ups waiting. Add a follow-up date when you log a note, call or email.</p>
      ) : (
        <>
          {overdue.length > 0 ? (
            <>
              <h3 className="sect">Overdue</h3>
              <ul className="list" aria-label="Overdue follow-ups">
                {overdue.map((i) => (
                  <Item key={i.id} item={i} />
                ))}
              </ul>
            </>
          ) : null}
          {upcoming.length > 0 ? (
            <>
              <h3 className="sect">Coming up</h3>
              <ul className="list" aria-label="Follow-ups coming up">
                {upcoming.map((i) => (
                  <Item key={i.id} item={i} />
                ))}
              </ul>
            </>
          ) : null}
        </>
      )}
    </section>
  );
}
