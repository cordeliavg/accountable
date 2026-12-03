import { useCallback, useState } from "react";
import { useNavigate } from "react-router";
import { DealForm } from "../components/forms/DealForm";
import { Icon } from "../components/Icon";
import { usePipeline } from "../api/hooks";
import type { StageKey } from "../api/types";
import { formatMoney, formatNumber } from "../lib/format";
import { Board } from "./pipeline/Board";
import { useMoveDeal } from "./pipeline/useMoveDeal";

export function PipelinePage() {
  const pipeline = usePipeline();
  const move = useMoveDeal();
  const navigate = useNavigate();
  const [query, setQuery] = useState("");
  const [adding, setAdding] = useState<StageKey | null>(null);
  const open = useCallback((id: number) => navigate(`/deals/${id}`), [navigate]);
  const add = useCallback((stage: StageKey) => setAdding(stage), []);
  const totals = pipeline.data?.open;

  return (
    <>
      <div className="bhead">
        <h1>Pipeline</h1>
        <div className="bt">
          <span>Open deals</span>
          <span className="mono" data-testid="open-count">
            {totals ? formatNumber(totals.count) : "–"}
          </span>
        </div>
        <div className="bt">
          <span>Total value</span>
          <span className="mono" data-testid="open-value">
            {totals ? formatMoney(totals.value_cents) : "–"}
          </span>
        </div>
        <div className="bt">
          <span>Expected revenue</span>
          <span className="mono" data-testid="open-expected">
            {totals ? formatMoney(totals.expected_cents) : "–"}
          </span>
        </div>
        <div className="searchbox" style={{ marginLeft: "auto" }}>
          <Icon name="search" />
          <input
            type="search"
            aria-label="Search deals on the board"
            placeholder="Search deals"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            style={{ width: 240 }}
          />
        </div>
        <button className="btn" onClick={() => setAdding("new")}>
          Add deal
        </button>
      </div>
      {pipeline.isPending ? (
        <p className="loading">Loading the board…</p>
      ) : pipeline.isError ? (
        <p className="panel loading" role="alert">
          Couldn't load the board. Check that the server is running, then refresh.
        </p>
      ) : (
        <div className="boardscroll">
          <Board pipeline={pipeline.data} query={query} onMove={(m) => move.mutate(m)} onOpen={open} onAdd={add} />
        </div>
      )}
      <DealForm
        open={adding !== null}
        onOpenChange={(o) => !o && setAdding(null)}
        defaults={adding ? { stage: adding } : undefined}
      />
    </>
  );
}
