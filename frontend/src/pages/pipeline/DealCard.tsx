import { memo, type KeyboardEvent } from "react";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { LateBadge } from "../../components/Badge";
import type { DealRow } from "../../api/types";
import { formatMoney, formatShortDate } from "../../lib/format";
import { STAGE_COLORS, isClosed } from "../../lib/stages";

/** The card's face: name, organization, value and date, the probability bar and the contact. */
export const CardFace = memo(function CardFace({ deal }: { deal: DealRow }) {
  const closed = isClosed(deal.stage);
  return (
    <>
      <span className="dn">{deal.name}</span>
      <span className="org">{deal.organization?.name ?? "No organization"}</span>
      <div className="cr">
        <span className="val mono">{formatMoney(deal.value_cents)}</span>
        {deal.late ? <LateBadge /> : <span className="date">{formatShortDate(deal.close_date)}</span>}
      </div>
      {closed ? null : (
        <>
          <div className="meter" aria-hidden="true">
            <i style={{ width: `${deal.probability}%`, background: STAGE_COLORS[deal.stage] }} />
          </div>
          <div className="meta">
            <span>{deal.probability}% likely</span>
            <span>{deal.late ? `Was due ${formatShortDate(deal.close_date)}` : (deal.main_contact?.name ?? "")}</span>
          </div>
        </>
      )}
    </>
  );
});

function cardLabel(deal: DealRow) {
  const parts = [deal.name, deal.organization?.name, formatMoney(deal.value_cents)];
  if (!isClosed(deal.stage)) parts.push(`${deal.probability}% likely`);
  if (deal.late) parts.push("late");
  return parts.filter(Boolean).join(", ");
}

/** A card on the board. A click opens the deal; a drag (after 6px, or Space) moves it. */
export const DealCard = memo(function DealCard({ deal, onOpen }: { deal: DealRow; onOpen: (id: number) => void }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: deal.id });
  const style = { transform: CSS.Translate.toString(transform), transition };
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Enter") {
      event.preventDefault();
      onOpen(deal.id);
      return;
    }
    listeners?.onKeyDown?.(event);
  };
  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`card${deal.late ? " islate" : ""}${isDragging ? " placeholder" : ""}`}
      data-deal-id={deal.id}
      {...attributes}
      {...listeners}
      // dnd-kit's attributes already make the card a focusable button; said here too so it shows.
      role="button"
      tabIndex={0}
      onKeyDown={onKeyDown}
      onClick={() => onOpen(deal.id)}
      aria-label={cardLabel(deal)}
      aria-describedby="board-instructions"
    >
      <CardFace deal={deal} />
    </div>
  );
});
