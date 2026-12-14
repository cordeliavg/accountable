/**
 * The Copilot panel (R57): beside the page, below the top bar. It isn't a dialog, so it doesn't
 * trap focus. Escape inside it closes it, and so do its close button and the Copilot button.
 */
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
  type RefObject,
} from "react";
import { Icon } from "../components/Icon";
import { Answer } from "./Answer";
import { ChangeCard } from "./ChangeCard";
import { CopilotNotice } from "./CopilotNotice";
import { useCopilot } from "./CopilotProvider";
import { Steps } from "./Steps";
import type { Conversation, Turn } from "./useConversation";
import { useCopilotStatus } from "./useCopilotStatus";

export const PANEL_ID = "copilot-panel";
export const MESSAGE_LIMIT = 2000;
export const EXAMPLES = [
  "Which deals close this month?",
  "Which follow-ups are overdue?",
  "Which open deals haven't moved in 30 days?",
  "Who owes us money?",
];
/** The gap between the top bar and the panel. */
const GAP = 12;

function Empty({ onAsk, disabled }: { onAsk: (question: string) => void; disabled: boolean }) {
  return (
    <div className="copilot-empty">
      <p>Ask about your CRM and your books, or ask for a change to the CRM.</p>
      <ul>
        {EXAMPLES.map((example) => (
          <li key={example}>
            <button type="button" className="copilot-example" disabled={disabled} onClick={() => onAsk(example)}>
              {example}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function TurnView({ turn, conversation }: { turn: Turn; conversation: Conversation }) {
  return (
    <div className="copilot-turn">
      <p className="copilot-question">{turn.question}</p>
      <Steps steps={turn.steps} />
      {turn.answer && <Answer answer={turn.answer} />}
      {turn.cards.map((item, index) => (
        <ChangeCard
          key={item.card.change}
          item={item}
          onConfirm={() => void conversation.confirm(turn.id, index, item.card)}
          onCancel={() => conversation.cancel(turn.id, index, item.card)}
        />
      ))}
      {turn.error && !turn.answer && <p className="copilot-meta">No answer.</p>}
      {turn.stopped && <p className="copilot-meta">Stopped</p>}
    </div>
  );
}

/** Escape pressed anywhere inside the panel closes it. */
function useEscapeInside(panel: RefObject<HTMLElement | null>, close: () => void) {
  useEffect(() => {
    const element = panel.current;
    if (!element) return;
    function onKey(event: globalThis.KeyboardEvent) {
      if (event.key !== "Escape") return;
      event.stopPropagation();
      close();
    }
    element.addEventListener("keydown", onKey);
    return () => element.removeEventListener("keydown", onKey);
  }, [panel, close]);
}

/** The panel's top: 12px below the top bar, measured once it's on screen. */
function usePlaceBelowTheTopBar(panel: RefObject<HTMLElement | null>) {
  useLayoutEffect(() => {
    const bar = document.querySelector(".topbar");
    const element = panel.current;
    if (bar && element)
      element.style.setProperty("top", `${bar.getBoundingClientRect().bottom + window.scrollY + GAP}px`);
  }, [panel]);
}

export function CopilotPanel() {
  const { close, conversation } = useCopilot();
  const status = useCopilotStatus();
  const [draft, setDraft] = useState("");
  const box = useRef<HTMLTextAreaElement>(null);
  const log = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLElement>(null);
  const noKey = status.data?.key_set === false;
  const { turns, pending } = conversation;

  useEffect(() => box.current?.focus(), []);
  useEscapeInside(panel, close);
  usePlaceBelowTheTopBar(panel);
  useEffect(() => {
    const messages = log.current;
    if (messages) messages.scrollTop = messages.scrollHeight;
  }, [turns]);

  function ask(question: string) {
    if (noKey || pending || !question.trim()) return;
    void conversation.send(question);
    setDraft("");
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    ask(draft);
  }

  function onBoxKey(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      ask(draft);
    }
  }

  function startOver() {
    conversation.reset();
    setDraft("");
    box.current?.focus();
  }

  return (
    <section id={PANEL_ID} ref={panel} className="copilot" aria-label="Copilot">
      <header className="copilot-head">
        <h2>Copilot</h2>
        <button
          type="button"
          className="iconbtn"
          title="New conversation"
          aria-label="New conversation"
          onClick={startOver}
        >
          <Icon name="compose" />
        </button>
        <button type="button" className="iconbtn" title="Close" aria-label="Close" onClick={close}>
          <Icon name="close" />
        </button>
      </header>
      <div className="copilot-messages" role="log" aria-live="polite" ref={log}>
        {turns.length === 0 ? (
          <Empty onAsk={ask} disabled={noKey} />
        ) : (
          turns.map((turn) => <TurnView key={turn.id} turn={turn} conversation={conversation} />)
        )}
      </div>
      <div className="copilot-foot">
        <CopilotNotice status={status.data} latest={turns.at(-1)?.error} />
        <form className="copilot-compose" onSubmit={submit}>
          <label className="sr-only" htmlFor="copilot-message">
            Message the Copilot
          </label>
          <textarea
            id="copilot-message"
            ref={box}
            rows={1}
            maxLength={MESSAGE_LIMIT}
            placeholder="Ask about your CRM or your books"
            value={draft}
            disabled={noKey}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={onBoxKey}
          />
          {pending ? (
            <button type="button" className="btn" onClick={conversation.stop}>
              Stop
            </button>
          ) : (
            <button type="submit" className="btn" disabled={noKey || !draft.trim()}>
              Send
            </button>
          )}
        </form>
        <p className="copilot-meta">Model: {status.data?.model ?? "…"}</p>
      </div>
    </section>
  );
}
