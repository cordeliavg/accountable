/**
 * Saving a drag (R28, R32, Risk 11): the board's cache changes at once, so every total
 * moves with the card; if the save fails, the saved snapshot comes back and a toast
 * says why.
 */
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { api, errorMessage } from "../../api/client";
import { refreshAfterChange, useStages } from "../../api/hooks";
import type { DealRow, Pipeline, StageKey } from "../../api/types";
import { applyMove } from "./boardMoves";

export interface MoveInput {
  dealId: number;
  stage: StageKey;
  index: number;
  before_id: number | null;
  after_id: number | null;
}

export const PIPELINE_KEY = ["pipeline"] as const;

export function useMoveDeal() {
  const queryClient = useQueryClient();
  const stages = useStages();
  const probability = (stage: StageKey) => stages.data?.find((s) => s.key === stage)?.probability ?? 0;

  return useMutation({
    mutationFn: (move: MoveInput) =>
      api<DealRow>(`/api/deals/${move.dealId}/move`, {
        method: "POST",
        body: { stage: move.stage, before_id: move.before_id, after_id: move.after_id },
      }),
    onMutate: async (move) => {
      await queryClient.cancelQueries({ queryKey: PIPELINE_KEY });
      const snapshot = queryClient.getQueryData<Pipeline>(PIPELINE_KEY);
      if (snapshot) {
        queryClient.setQueryData<Pipeline>(
          PIPELINE_KEY,
          applyMove(snapshot, move.dealId, move.stage, move.index, probability),
        );
      }
      return { snapshot };
    },
    onError: (error, _move, context) => {
      if (context?.snapshot) queryClient.setQueryData(PIPELINE_KEY, context.snapshot);
      toast.error(`Couldn't move the deal: ${errorMessage(error)}`);
    },
    onSettled: () => refreshAfterChange(queryClient),
  });
}
