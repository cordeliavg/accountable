import { useMemo, useState } from "react";
import { Link } from "react-router";
import { DataTable, columnHelper } from "../components/DataTable";
import { DeleteDialog } from "../components/DeleteDialog";
import { Money } from "../components/Money";
import { RowActions } from "../components/RowActions";
import { OrganizationForm } from "../components/forms/OrganizationForm";
import { useOrganization, useOrganizations } from "../api/hooks";
import type { OrganizationRow } from "../api/types";
import { useTableQuery } from "../lib/useTableQuery";

const helper = columnHelper<OrganizationRow>();

export function OrganizationsPage() {
  const { query, update } = useTableQuery("name");
  const list = useOrganizations(query);
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<OrganizationRow | null>(null);
  const [deleting, setDeleting] = useState<OrganizationRow | null>(null);

  const columns = useMemo(
    () =>
      helper.columns([
        helper.accessor("name", {
          id: "name",
          header: "Name",
          cell: (info) => (
            <Link className="rowname" to={`/organizations/${info.row.original.id}`}>
              {info.getValue()}
            </Link>
          ),
        }),
        helper.accessor("industry", { id: "industry", header: "Industry", cell: (info) => info.getValue() ?? "" }),
        helper.accessor("website", { id: "website", header: "Website", cell: (info) => info.getValue() ?? "" }),
        helper.accessor("contacts_count", {
          id: "contacts",
          header: "Contacts",
          cell: (info) => <span className="mono">{info.getValue()}</span>,
        }),
        helper.accessor("deals_count", {
          id: "deals",
          header: "Deals",
          cell: (info) => <span className="mono">{info.getValue()}</span>,
        }),
        helper.accessor("open_value_cents", {
          id: "open_value",
          header: "Open deals",
          cell: (info) => <Money cents={info.getValue()} />,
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
        <h1>Organizations</h1>
        <button className="btn" onClick={() => setAdding(true)}>
          Add organization
        </button>
      </div>
      <DataTable
        label="Organizations"
        columns={columns}
        rows={list.data?.items}
        total={list.data?.total ?? 0}
        isLoading={list.isPending}
        isError={list.isError}
        query={query}
        onQueryChange={update}
        numeric={["contacts", "deals", "open_value"]}
        searchPlaceholder="Search organizations"
        empty={{
          title: "No organizations yet",
          text: "Add the companies you sell to.",
          action: (
            <button className="btn" onClick={() => setAdding(true)}>
              Add organization
            </button>
          ),
        }}
      />
      <OrganizationForm open={adding} onOpenChange={setAdding} />
      {editing ? <EditOrganization id={editing.id} onClose={() => setEditing(null)} /> : null}
      {deleting ? (
        <DeleteDialog
          kind="organizations"
          id={deleting.id}
          name={deleting.name}
          open
          onOpenChange={(open) => !open && setDeleting(null)}
        />
      ) : null}
    </>
  );
}

/** The table's rows leave out notes, so editing loads the whole record first. */
function EditOrganization({ id, onClose }: { id: number; onClose: () => void }) {
  const organization = useOrganization(id);
  return (
    <OrganizationForm
      open={organization.isSuccess}
      onOpenChange={(open) => !open && onClose()}
      organization={organization.data}
    />
  );
}
