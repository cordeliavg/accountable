import { memo } from "react";
import { Link } from "react-router";
import { useDroppable } from "@dnd-kit/core";
import { SortableContext, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { StageDot } from "../../components/StagePill";
import type { DealRow, PipelineColumn } from "../../api/types";
import { formatNumber, formatShortMoney } from "../../lib/format";
import { DealCard } from "./DealCard";

export const Column = memo(function Column({
  column,
  ids,
  limit,
  deals,
  onOpen,
  onAdd,
  onShowMore,
}: {
  column: PipelineColumn;
  /** Every card in the column that matches the board search, in order. */
  ids: number[];
  /** How many of them to draw; the rest wait behind "Show more". */
  limit: number;
  deals: Map<number, DealRow>;
  onOpen: (id: number) => void;
  onAdd: (stage: PipelineColumn["stage"]) => void;
  onShowMore: (stage: PipelineColumn["stage"]) => void;
}) {
  const shown = ids.length > limit ? ids.slice(0, limit) : ids;
  const hidden = ids.length - shown.length;
  const { setNodeRef } = useDroppable({ id: column.stage });
  const headingId = `col-${column.stage}`;
  return (
    <section
      ref={setNodeRef}
      className={`col${column.closed ? " closedcol" : ""}`}
      aria-labelledby={headingId}
      data-stage={column.stage}
    >
      <div className="ch">
        <div className="ct">
          <StageDot stage={column.stage} />
          <h2 id={headingId}>{column.name}</h2>
          <span className="n" aria-label={`${column.count} deals`}>
            {column.count}
          </span>
        </div>
        <div className="cvals">
          <span>
            Value
            <b className="mono" data-testid={`value-${column.stage}`}>
              {formatShortMoney(column.value_cents)}
            </b>
          </span>
          {column.closed ? null : (
            <span>
              Expected
              <b className="mono" data-testid={`expected-${column.stage}`}>
                {formatShortMoney(column.expected_cents)}
              </b>
            </span>
          )}
        </div>
        {column.closed ? <div className="cnote">Closed in the last 90 days</div> : null}
      </div>
      <SortableContext id={column.stage} items={shown} strategy={verticalListSortingStrategy}>
        <div className="cards">
          {shown.map((id) => {
            const deal = deals.get(id);
            return deal ? <DealCard key={id} deal={deal} onOpen={onOpen} /> : null;
          })}
        </div>
      </SortableContext>
      {hidden > 0 ? (
        <button className="adddeal showmore" onClick={() => onShowMore(column.stage)}>
          Show {formatNumber(Math.min(hidden, 50))} more{" "}
          <span className="muted">({formatNumber(hidden)} not shown)</span>
        </button>
      ) : null}
      {column.closed ? (
        <Link className="colfoot" to={`/deals?stage=${column.stage}`}>
          View all in Deals
        </Link>
      ) : (
        <button className="adddeal" onClick={() => onAdd(column.stage)}>
          + Add deal
        </button>
      )}
    </section>
  );
});
