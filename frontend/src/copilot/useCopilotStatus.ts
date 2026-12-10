/** Whether the Copilot is ready, asked when the panel opens and after each answer (R64, R65). */
import { useQuery } from "@tanstack/react-query";
import { api } from "../api/client";
import type { CopilotStatus } from "../api/types";

export const STATUS_KEY = ["copilot-status"] as const;

export function useCopilotStatus() {
  return useQuery({
    queryKey: STATUS_KEY,
    queryFn: () => api<CopilotStatus>("/api/copilot/status"),
    // Asked again each time the panel opens; the backend keeps OpenRouter's answer for 10 seconds.
    staleTime: 0,
    retry: false,
  });
}
