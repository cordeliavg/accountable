/**
 * The Copilot's conversation (R57, R58, R61): the turns on screen, and the messages sent back
 * to the backend with each question. It lives in CopilotProvider, so it stays while the person
 * moves between pages, and is gone after a reload or a sign-out. Nothing of it is saved.
 */
import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useRef, useState } from "react";
import { api, ApiError, apiStream, errorMessage, isAbort } from "../api/client";
import { refreshAfterChange } from "../api/hooks";
import type {
  CopilotCard,
  CopilotEvent,
  CopilotMessage,
  CopilotProblem,
  CopilotRecord,
  CopilotStepState,
} from "../api/types";

export type CardState = "waiting" | "saving" | "done" | "cancelled" | "failed" | "expired";
export interface CardItem {
  card: CopilotCard;
  state: CardState;
  message?: string;
}
export interface Step {
  id: number;
  label: string;
  state: CopilotStepState;
}
export interface AnswerView {
  text: string;
  based_on: CopilotRecord[];
  looked_up: boolean;
  model: string;
}
export interface Turn {
  id: number;
  question: string;
  steps: Step[];
  cards: CardItem[];
  answer?: AnswerView;
  error?: CopilotProblem;
  stopped?: boolean;
  pending: boolean;
}

export const EXPIRED = "This change has expired. Ask again.";

/** What the Copilot is told about a card once it's settled, so it knows in the next answer. */
const NOTES: Record<"done" | "cancelled" | "expired" | "failed", (summary: string, why?: string) => string> = {
  done: (summary) => `The person confirmed the change "${summary}", and it was saved.`,
  cancelled: (summary) => `The person cancelled the change "${summary}". Nothing changed.`,
  expired: (summary) => `The change "${summary}" had expired, so it wasn't made.`,
  failed: (summary, why) => `The change "${summary}" couldn't be saved: ${why}`,
};

function withEvent(turn: Turn, event: CopilotEvent): Turn {
  switch (event.type) {
    case "step": {
      const step = { id: event.id, label: event.label, state: event.state };
      const known = turn.steps.some((s) => s.id === event.id);
      return { ...turn, steps: known ? turn.steps.map((s) => (s.id === event.id ? step : s)) : [...turn.steps, step] };
    }
    case "card":
      return { ...turn, cards: [...turn.cards, { card: event.card, state: "waiting" }] };
    case "answer":
      return {
        ...turn,
        answer: { text: event.text, based_on: event.based_on, looked_up: event.looked_up, model: event.model },
      };
    case "error":
      return { ...turn, error: { code: event.code, message: event.message } };
  }
}

/** Once an answer ends, a step still running never will. */
const finished = (turn: Turn): Turn => ({
  ...turn,
  pending: false,
  steps: turn.steps.map((s) => (s.state === "running" ? { ...s, state: "failed" } : s)),
});

export function useConversation(onAnswered: () => void) {
  const queryClient = useQueryClient();
  const [turns, setTurns] = useState<Turn[]>([]);
  const history = useRef<CopilotMessage[]>([]);
  const controller = useRef<AbortController | null>(null);
  /** True from a question's press until its answer ends, so a second press before React redraws is ignored. */
  const asking = useRef(false);
  const saving = useRef(new Set<string>());
  const nextId = useRef(1);
  const pending = turns.some((t) => t.pending);

  const update = useCallback((id: number, change: (turn: Turn) => Turn) => {
    setTurns((all) => all.map((t) => (t.id === id ? change(t) : t)));
  }, []);

  const setCard = useCallback(
    (turnId: number, index: number, item: Partial<CardItem>) =>
      update(turnId, (t) => ({ ...t, cards: t.cards.map((c, i) => (i === index ? { ...c, ...item } : c)) })),
    [update],
  );

  const note = (content: string) => history.current.push({ role: "app", content });

  /** A new message cancels the cards still waiting (R61). */
  function cancelWaiting() {
    for (const turn of turns) {
      turn.cards.forEach((item, index) => {
        if (item.state !== "waiting") return;
        note(NOTES.cancelled(item.card.summary));
        setCard(turn.id, index, { state: "cancelled" });
      });
    }
  }

  async function send(question: string) {
    const text = question.trim();
    if (!text || pending || asking.current) return;
    asking.current = true;
    cancelWaiting();
    const id = nextId.current++;
    history.current = [...history.current, { role: "user", content: text }];
    setTurns((all) => [...all, { id, question: text, steps: [], cards: [], pending: true }]);
    const abort = new AbortController();
    controller.current = abort;
    try {
      const events = apiStream<CopilotEvent>("/api/copilot/messages", { messages: history.current }, abort.signal);
      for await (const event of events) {
        if (event.type === "answer") history.current = [...history.current, ...event.history];
        update(id, (t) => withEvent(t, event));
      }
    } catch (error) {
      if (isAbort(error)) update(id, (t) => ({ ...t, stopped: true }));
      else update(id, (t) => ({ ...t, error: { code: "error", message: errorMessage(error) } }));
    } finally {
      if (controller.current === abort) controller.current = null;
      asking.current = false;
      update(id, finished);
      onAnswered();
    }
  }

  function stop() {
    controller.current?.abort();
  }

  function reset() {
    stop();
    history.current = [];
    saving.current.clear();
    setTurns([]);
  }

  async function confirm(turnId: number, index: number, card: CopilotCard) {
    if (saving.current.has(card.change)) return;
    saving.current.add(card.change);
    setCard(turnId, index, { state: "saving" });
    try {
      await api("/api/copilot/changes/confirm", { method: "POST", body: { change: card.change } });
      note(NOTES.done(card.summary));
      setCard(turnId, index, { state: "done" });
      void refreshAfterChange(queryClient);
    } catch (error) {
      const expired = error instanceof ApiError && error.code === "change_expired";
      const why = errorMessage(error);
      note(expired ? NOTES.expired(card.summary) : NOTES.failed(card.summary, why));
      setCard(turnId, index, expired ? { state: "expired", message: EXPIRED } : { state: "failed", message: why });
    }
  }

  function cancel(turnId: number, index: number, card: CopilotCard) {
    note(NOTES.cancelled(card.summary));
    setCard(turnId, index, { state: "cancelled" });
  }

  return { turns, pending, send, stop, reset, confirm, cancel };
}

export type Conversation = ReturnType<typeof useConversation>;
