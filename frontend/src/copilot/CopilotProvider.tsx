/**
 * Whether the Copilot panel is open, and its conversation (R57). It sits inside the signed-in
 * app, so both last while the person moves between pages and are gone on a sign-out or reload.
 */
import { useQueryClient } from "@tanstack/react-query";
import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import { type Conversation, useConversation } from "./useConversation";
import { STATUS_KEY } from "./useCopilotStatus";

interface Copilot {
  open: boolean;
  toggle(): void;
  close(): void;
  button: RefObject<HTMLButtonElement | null>;
  conversation: Conversation;
}

const CopilotContext = createContext<Copilot | null>(null);

export function CopilotProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement | null>(null);
  const conversation = useConversation(() => void queryClient.invalidateQueries({ queryKey: STATUS_KEY }));

  /** Focus goes back to the Copilot button. */
  const close = useCallback(() => {
    setOpen(false);
    button.current?.focus();
  }, []);
  const toggle = useCallback(() => (open ? close() : setOpen(true)), [open, close]);

  const value = useMemo(() => ({ open, toggle, close, button, conversation }), [open, toggle, close, conversation]);
  return <CopilotContext.Provider value={value}>{children}</CopilotContext.Provider>;
}

export function useCopilot(): Copilot {
  const copilot = useContext(CopilotContext);
  if (!copilot) throw new Error("useCopilot needs a CopilotProvider");
  return copilot;
}
