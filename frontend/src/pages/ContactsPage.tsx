import { useMemo, useState } from "react";
import { Link } from "react-router";
import { DataTable, columnHelper } from "../components/DataTable";
import { DeleteDialog } from "../components/DeleteDialog";
import { RowActions } from "../components/RowActions";
import { StatusPill } from "../components/StatusPill";
import { ContactForm } from "../components/forms/ContactForm";
import { useContacts } from "../api/hooks";
import type { ContactRow, StatusKey } from "../api/types";
import { STATUS_NAMES } from "../lib/stages";
import { useTableQuery } from "../lib/useTableQuery";

const helper = columnHelper<ContactRow>();
const FILTERS: { key: "" | StatusKey; label: string }[] = [
  { key: "", label: "All" },
  ...(Object.keys(STATUS_NAMES) as StatusKey[]).map((key) => ({ key, label: STATUS_NAMES[key] })),
];

export function ContactsPage() {
  const { query, filter, update } = useTableQuery("name", "status");
  const status = (filter || undefined) as StatusKey | undefined;
  const list = useContacts({ ...query, status });
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<ContactRow | null>(null);
  const [deleting, setDeleting] = useState<ContactRow | null>(null);

  const columns = useMemo(
    () =>
      helper.columns([
        helper.accessor("name", {
          id: "name",
          header: "Name",
          cell: (info) => (
            <Link className="rowname" to={`/contacts/${info.row.original.id}`}>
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
        helper.accessor("job_title", { id: "job_title", header: "Job title", cell: (info) => info.getValue() ?? "" }),
        helper.accessor("email", { id: "email", header: "Email", cell: (info) => info.getValue() ?? "" }),
        helper.accessor("phone", {
          id: "phone",
          header: "Phone",
          cell: (info) => <span className="mono">{info.getValue() ?? ""}</span>,
        }),
        helper.accessor("status", {
          id: "status",
          header: "Status",
          cell: (info) => <StatusPill status={info.getValue()} />,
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
        <h1>Contacts</h1>
        <button className="btn" onClick={() => setAdding(true)}>
          Add contact
        </button>
      </div>
      <DataTable
        label="Contacts"
        columns={columns}
        rows={list.data?.items}
        total={list.data?.total ?? 0}
        isLoading={list.isPending}
        isError={list.isError}
        query={query}
        onQueryChange={update}
        searchPlaceholder="Search contacts"
        filtered={status !== undefined}
        onClearFilters={() => update({ filter: "", page: 1 })}
        filters={
          <div className="segmented" role="group" aria-label="Status">
            {FILTERS.map((f) => (
              <button
                key={f.key}
                aria-pressed={(status ?? "") === f.key}
                onClick={() => update({ filter: f.key, page: 1 })}
              >
                {f.label}
              </button>
            ))}
          </div>
        }
        empty={{
          title: "No contacts yet",
          text: "Add the people you talk to.",
          action: (
            <button className="btn" onClick={() => setAdding(true)}>
              Add contact
            </button>
          ),
        }}
      />
      <ContactForm open={adding} onOpenChange={setAdding} />
      <ContactForm
        open={editing !== null}
        onOpenChange={(open) => !open && setEditing(null)}
        contact={editing ?? undefined}
      />
      {deleting ? (
        <DeleteDialog
          kind="contacts"
          id={deleting.id}
          name={deleting.name}
          open
          onOpenChange={(open) => !open && setDeleting(null)}
        />
      ) : null}
    </>
  );
}
