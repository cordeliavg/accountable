import { useMemo, useState } from "react";
import { Link } from "react-router";
import { LateBadge } from "../components/Badge";
import { DataTable, columnHelper } from "../components/DataTable";
import { DeleteDialog } from "../components/DeleteDialog";
import { Money } from "../components/Money";
import { RowActions } from "../components/RowActions";
import { StagePill } from "../components/StagePill";
import { DealForm } from "../components/forms/DealForm";
import { useDeals } from "../api/hooks";
import type { DealRow, StageKey } from "../api/types";
import { formatDate } from "../lib/format";
import { STAGE_NAMES, STAGE_ORDER } from "../lib/stages";
import { useTableQuery } from "../lib/useTableQuery";

const helper = columnHelper<DealRow>();

export function DealsPage() {
  const { query, filter, update } = useTableQuery("name", "stage");
  const stage = (STAGE_ORDER.includes(filter as StageKey) ? filter : undefined) as StageKey | undefined;
  const list = useDeals({ ...query, stage });
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<DealRow | null>(null);
  const [deleting, setDeleting] = useState<DealRow | null>(null);

  const columns = useMemo(
    () =>
      helper.columns([
        helper.accessor("name", {
          id: "name",
          header: "Name",
          cell: (info) => (
            <Link className="rowname" to={`/deals/${info.row.original.id}`}>
              {info.getValue()}
            </Link>
          ),
        }),
        helper.accessor((row) => row.organization?.name ?? "", {
          id: "organization",
          header: "Organization",
          cell: (info) => {
            const org = info.row.original.organization;
            return org ? (
              <Link to={`/organizations/${org.id}`}>{org.name}</Link>
            ) : (
              <span className="muted">No organization</span>
            );
          },
        }),
        helper.accessor((row) => row.main_contact?.name ?? "", {
          id: "main_contact",
          header: "Main contact",
          cell: (info) => {
            const person = info.row.original.main_contact;
            return person ? <Link to={`/contacts/${person.id}`}>{person.name}</Link> : "";
          },
        }),
        helper.accessor("stage", {
          id: "stage",
          header: "Stage",
          cell: (info) => <StagePill stage={info.getValue()} />,
        }),
        helper.accessor("value_cents", {
          id: "value",
          header: "Value",
          cell: (info) => <Money cents={info.getValue()} />,
        }),
        helper.accessor("probability", {
          id: "probability",
          header: "Probability",
          cell: (info) => <span className="mono">{info.getValue()}%</span>,
        }),
        helper.accessor("close_date", {
          id: "close_date",
          header: "Close date",
          cell: (info) => (
            <span style={{ display: "inline-flex", gap: 8, alignItems: "center" }}>
              <span className="mono">{formatDate(info.getValue())}</span>
              {info.row.original.late ? <LateBadge /> : null}
            </span>
          ),
        }),
        helper.display({
          id: "actions",
          header: () => <span className="sr-only">Actions</span>,
          enableSorting: false,
          cell: (info) => (
            <RowActions
              name={info.row.original.name}
              onEdit={() => setEditing(info.row.original)}
              onDelete={() => setDeleting(info.row.original)}
            />
          ),
        }),
      ]),
    [],
  );

  return (
    <>
      <div className="pagehead">
        <h1>Deals</h1>
        <button className="btn" onClick={() => setAdding(true)}>
          Add deal
        </button>
      </div>
      <DataTable
        label="Deals"
        columns={columns}
        rows={list.data?.items}
        total={list.data?.total ?? 0}
        isLoading={list.isPending}
        isError={list.isError}
        query={query}
        onQueryChange={update}
        numeric={["value", "probability"]}
        searchPlaceholder="Search deals, organizations or contacts"
        filtered={stage !== undefined}
        onClearFilters={() => update({ filter: "", page: 1 })}
        filters={
          <label className="switchrow">
            Stage
            <select
              className="selectbox"
              value={stage ?? ""}
              onChange={(e) => update({ filter: e.target.value, page: 1 })}
            >
              <option value="">All stages</option>
              {STAGE_ORDER.map((key) => (
                <option key={key} value={key}>
                  {STAGE_NAMES[key]}
                </option>
              ))}
            </select>
          </label>
        }
        empty={{
          title: "No deals yet",
          text: "Add the sales you're working on.",
          action: (
            <button className="btn" onClick={() => setAdding(true)}>
              Add deal
            </button>
          ),
        }}
      />
      <DealForm open={adding} onOpenChange={setAdding} />
      <DealForm
        open={editing !== null}
        onOpenChange={(open) => !open && setEditing(null)}
        deal={editing ?? undefined}
      />
      {deleting ? (
        <DeleteDialog
          kind="deals"
          id={deleting.id}
          name={deleting.name}
          open
          onOpenChange={(open) => !open && setDeleting(null)}
        />
      ) : null}
    </>
  );
}
