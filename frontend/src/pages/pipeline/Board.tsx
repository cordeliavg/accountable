/**
 * The board (R28-R32, R43): six columns of cards that drag between and within
 * columns, by mouse and by keyboard. While a card is dragged it lifts straight up and
 * the other cards slide aside; nothing is ever drawn as an empty box.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  MeasuringStrategy,
  PointerSensor,
  closestCenter,
  closestCorners,
  getFirstCollision,
  pointerWithin,
  rectIntersection,
  useSensor,
  useSensors,
  type Announcements,
  type CollisionDetection,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
  type UniqueIdentifier,
} from "@dnd-kit/core";
import { arrayMove, sortableKeyboardCoordinates } from "@dnd-kit/sortable";
import type { DealRow, Pipeline, StageKey } from "../../api/types";
import { STAGE_ORDER, stageName } from "../../lib/stages";
import { Column } from "./Column";
import { CardFace } from "./DealCard";
import { matchesSearch, neighbours } from "./boardMoves";
import type { MoveInput } from "./useMoveDeal";

type Items = Record<StageKey, number[]>;

/** Each column draws this many cards at first, then 50 more at a time (owner's choice after the Risk 8 check). */
export const CARDS_PER_STEP = 50;

function itemsFrom(pipeline: Pipeline, query: string): Items {
  const items = {} as Items;
  for (const column of pipeline.columns) {
    items[column.stage] = column.deals.filter((d) => matchesSearch(d, query)).map((d) => d.id);
  }
  return items;
}

const isStage = (id: UniqueIdentifier): id is StageKey =>
  typeof id === "string" && (STAGE_ORDER as string[]).includes(id);

export function Board({
  pipeline,
  query,
  onMove,
  onOpen,
  onAdd,
}: {
  pipeline: Pipeline;
  query: string;
  onMove: (move: MoveInput) => void;
  onOpen: (id: number) => void;
  onAdd: (stage: StageKey) => void;
}) {
  // The server's board, filtered by the search, unless a drag is under way. A drag works
  // on its own copy of the board, which stays drawn after the drop until the server's
  // board or the search changes (the move's optimistic update changes the board at once).
  const serverItems = useMemo(() => itemsFrom(pipeline, query), [pipeline, query]);
  const [drag, setDrag] = useState<{ items: Items; pipeline: Pipeline; query: string } | null>(null);
  const [activeId, setActiveId] = useState<number | null>(null);
  const items =
    drag && (activeId !== null || (drag.pipeline === pipeline && drag.query === query)) ? drag.items : serverItems;
  const [limits, setLimits] = useState<Partial<Record<StageKey, number>>>({});
  const showMore = useCallback(
    (stage: StageKey) => setLimits((old) => ({ ...old, [stage]: (old[stage] ?? CARDS_PER_STEP) + CARDS_PER_STEP })),
    [],
  );
  const before = useRef<Items | null>(null);
  // The drag's board as of the last change, for the drag's own handlers, which can run
  // before React draws that change. Set only by the handlers below.
  const latest = useRef(items);
  const lastOverId = useRef<UniqueIdentifier | null>(null);
  const movedToNewColumn = useRef(false);

  // After a card changes column, the cards are measured again; hold the last target for
  // a frame so the card can't flip back and forth between two columns.
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      movedToNewColumn.current = false;
    });
    return () => cancelAnimationFrame(frame);
  }, [items]);

  const setItems = (next: Items) => {
    latest.current = next;
    setDrag((old) => (old ? { ...old, items: next } : old));
  };

  const deals = useMemo(() => {
    const map = new Map<number, DealRow>();
    for (const column of pipeline.columns) for (const d of column.deals) map.set(d.id, d);
    return map;
  }, [pipeline]);

  const sensors = useSensors(
    // A drag starts only after the pointer moves 6px, so a click opens the deal (Risk 6).
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
      // Space picks up and drops; Enter is left to open the deal.
      keyboardCodes: { start: ["Space"], cancel: ["Escape"], end: ["Space", "Enter"] },
    }),
  );

  const findStage = useCallback((id: UniqueIdentifier, from: Items = latest.current): StageKey | undefined => {
    if (isStage(id)) return id;
    return STAGE_ORDER.find((stage) => from[stage].includes(Number(id)));
  }, []);

  /**
   * Which card or column the dragged card is over: whatever is under the pointer (or,
   * with the keyboard, under the card), and inside a column, the nearest of its cards.
   * This follows dnd-kit's own example for lists in several columns.
   */
  const collisionDetection: CollisionDetection = useCallback((args) => {
    // The keyboard moves one step at a time, so it can't flip-flop: nearest corners works.
    if (!args.pointerCoordinates) return closestCorners(args);
    const underPointer = pointerWithin(args);
    const hits = underPointer.length > 0 ? underPointer : rectIntersection(args);
    let overId = getFirstCollision(hits, "id");
    if (overId != null) {
      if (isStage(overId)) {
        const cardsInColumn = latest.current[overId];
        if (cardsInColumn.length > 0) {
          const nearest = closestCenter({
            ...args,
            droppableContainers: args.droppableContainers.filter(
              (c) => c.id !== overId && cardsInColumn.includes(Number(c.id)),
            ),
          });
          overId = nearest[0]?.id ?? overId;
        }
      }
      lastOverId.current = overId;
      return [{ id: overId }];
    }
    if (movedToNewColumn.current) lastOverId.current = args.active.id;
    return lastOverId.current != null ? [{ id: lastOverId.current }] : [];
  }, []);

  const onDragStart = ({ active }: DragStartEvent) => {
    latest.current = items;
    before.current = items;
    setDrag({ items, pipeline, query });
    setActiveId(Number(active.id));
  };

  const onDragOver = ({ active, over }: DragOverEvent) => {
    if (!over) return;
    const from = findStage(active.id);
    const to = findStage(over.id);
    if (!from || !to || from === to) return;
    movedToNewColumn.current = true;
    const old = latest.current;
    const fromIds = old[from].filter((id) => id !== Number(active.id));
    const toIds = old[to].filter((id) => id !== Number(active.id));
    let index = toIds.length;
    if (!isStage(over.id)) {
      const overIndex = toIds.indexOf(Number(over.id));
      const activeRect = active.rect.current.translated;
      const below = activeRect && activeRect.top > over.rect.top + over.rect.height / 2;
      index = overIndex >= 0 ? overIndex + (below ? 1 : 0) : toIds.length;
    }
    setItems({ ...old, [from]: fromIds, [to]: [...toIds.slice(0, index), Number(active.id), ...toIds.slice(index)] });
  };

  const finish = () => {
    lastOverId.current = null;
    setActiveId(null);
    before.current = null;
  };

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    const start = before.current;
    const dealId = Number(active.id);
    const stage = findStage(active.id);
    if (!over || !stage || !start) {
      if (start) setItems(start);
      finish();
      return;
    }
    let ids = latest.current[stage];
    const overStage = findStage(over.id);
    if (overStage === stage && !isStage(over.id)) {
      const from = ids.indexOf(dealId);
      const to = ids.indexOf(Number(over.id));
      if (from !== to && to >= 0) ids = arrayMove(ids, from, to);
    }
    const final = { ...latest.current, [stage]: ids };
    setItems(final);
    // A card dropped below the last one drawn stays drawn, where it was dropped.
    const dropped = ids.indexOf(dealId);
    setLimits((old) => (dropped < (old[stage] ?? CARDS_PER_STEP) ? old : { ...old, [stage]: dropped + 1 }));
    const startStage = findStage(active.id, start);
    const unchanged = startStage === stage && start[stage].indexOf(dealId) === ids.indexOf(dealId);
    finish();
    if (unchanged) return;
    // The index counts every card in the column, including any hidden by the search.
    const column = pipeline.columns.find((c) => c.stage === stage)!;
    const { before_id, after_id } = neighbours(ids, dealId);
    const others = column.deals.filter((d) => d.id !== dealId).map((d) => d.id);
    const index = before_id === null ? 0 : others.indexOf(before_id) + 1;
    onMove({ dealId, stage, index, before_id, after_id });
  };

  const onDragCancel = () => {
    if (before.current) setItems(before.current);
    finish();
  };

  const announcements: Announcements = {
    onDragStart: ({ active }) => `Picked up ${deals.get(Number(active.id))?.name ?? "the deal"}.`,
    onDragOver: ({ active, over }) => {
      if (!over) return `${deals.get(Number(active.id))?.name ?? "The deal"} is no longer over a column.`;
      const stage = findStage(over.id);
      return stage ? `${deals.get(Number(active.id))?.name} is over ${stageName(stage)}.` : undefined;
    },
    onDragEnd: ({ active, over }) => {
      const stage = over ? findStage(over.id) : undefined;
      return stage
        ? `${deals.get(Number(active.id))?.name} was dropped in ${stageName(stage)}.`
        : `${deals.get(Number(active.id))?.name} was put back.`;
    },
    onDragCancel: ({ active }) => `Moving ${deals.get(Number(active.id))?.name} was cancelled. It's back where it was.`,
  };

  // While a card is dragged it is always drawn, even past the column's limit: a card
  // that isn't drawn has nowhere to show where it will land.
  const shownLimit = (stage: StageKey) =>
    Math.max(limits[stage] ?? CARDS_PER_STEP, activeId !== null ? items[stage].indexOf(activeId) + 1 : 0);

  const active = activeId !== null ? deals.get(activeId) : undefined;
  return (
    <DndContext
      sensors={sensors}
      collisionDetection={collisionDetection}
      measuring={{ droppable: { strategy: MeasuringStrategy.Always } }}
      onDragStart={onDragStart}
      onDragOver={onDragOver}
      onDragEnd={onDragEnd}
      onDragCancel={onDragCancel}
      accessibility={{
        announcements,
        screenReaderInstructions: {
          draggable:
            "To move a deal, press Space to pick it up, use the arrow keys to move it, then press Space to drop it, or Escape to cancel. Press Enter to open the deal.",
        },
      }}
    >
      <p id="board-instructions" className="sr-only">
        Press Enter to open the deal. Press Space to pick it up, the arrow keys to move it, Space to drop it, or Escape
        to cancel.
      </p>
      <div className="board">
        {pipeline.columns.map((column) => (
          <Column
            key={column.stage}
            column={column}
            ids={items[column.stage]}
            limit={shownLimit(column.stage)}
            deals={deals}
            onOpen={onOpen}
            onAdd={onAdd}
            onShowMore={showMore}
          />
        ))}
      </div>
      <DragOverlay>
        {active ? (
          <div className="card lifted">
            <CardFace deal={active} />
          </div>
        ) : null}
      </DragOverlay>
    </DndContext>
  );
}
