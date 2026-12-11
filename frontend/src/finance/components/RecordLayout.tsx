import { Pencil, Trash2 } from "lucide-react";
import type { ComponentType, ReactNode } from "react";
import { Link } from "react-router";

import { AddedBy } from "../../components/AddedBy";
import type { Authorship } from "../lib/records";
import { PageHeader } from "./PageHeader";

/** A record page's own button after Edit, such as Archive, in place of Delete or before it. */
export type HeaderAction = { label: string; icon: ReactNode; onClick: () => void; pending?: boolean };

/** A page has Edit, then its own button, Delete, or both in that order. */
type HeaderButtons = { onDelete: () => void; action?: HeaderAction } | { action: HeaderAction; onDelete?: () => void };

type HeaderProps = HeaderButtons & { title: string; chips?: ReactNode; onEdit: () => void };

export function RecordHeader({ title, chips, onEdit, onDelete, action }: HeaderProps) {
  const remove = onDelete && { label: "Delete", icon: <Trash2 size={15} aria-hidden="true" />, onClick: onDelete };
  const buttons: HeaderAction[] = [action, remove].filter((button) => button !== undefined);
  return (
    <PageHeader title={title}>
      {chips}
      <div className="ml-auto flex flex-none gap-2">
        <button type="button" className="btn btn-secondary bg-panel" onClick={onEdit}>
          <Pencil size={15} aria-hidden="true" />
          Edit
        </button>
        {/* Kept in place by position, so a button that changes, such as Mark paid to Mark unpaid, keeps focus. */}
        {buttons.map((button, place) => (
          <button
            key={place}
            type="button"
            className="btn btn-secondary bg-panel"
            disabled={button.pending}
            onClick={button.onClick}
          >
            {button.icon}
            {button.label}
          </button>
        ))}
      </div>
    </PageHeader>
  );
}

export function RecordColumns({ side, children }: { side: ReactNode; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[minmax(0,380px)_minmax(0,1fr)] items-start gap-3 pb-4">
      <div className="flex min-w-0 flex-col gap-3">{side}</div>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

export function SidePanel({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section aria-label={title} className="panel px-[18px] py-4">
      <div className="flex items-center justify-between gap-3">
        <h2>{title}</h2>
        {action}
      </div>
      <div className="mt-1.5">{children}</div>
    </section>
  );
}

/**
 * A panel another area adds to a record page, such as a deal's quotes, given the record as
 * the page has it. App.tsx hands the panels to the page, so the page never names that area.
 */
export type RecordPanel<R> = { name: string; Panel: ComponentType<{ record: R }> };

/** The panels other areas add, below the page's own in its side column, in the order given. */
export function AddedPanels<R>({ panels, record }: { panels: RecordPanel<R>[]; record: R }) {
  return (
    <>
      {panels.map(({ name, Panel }) => (
        <Panel key={name} record={record} />
      ))}
    </>
  );
}

export function Detail({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-1">
      <dt className="flex-none text-[13px] leading-[18px] font-semibold">{label}</dt>
      <dd className="min-w-0 text-right break-words">{children}</dd>
    </div>
  );
}

export function LinkedList({
  items,
  empty,
}: {
  /** Each name is the link's text, such as a quote's number in JetBrains Mono. */
  items: { key: number; to: string; name: ReactNode; hint?: ReactNode; end?: ReactNode }[];
  empty: string;
}) {
  if (items.length === 0) return <p className="py-1 text-muted">{empty}</p>;
  return (
    <ul>
      {items.map((item) => (
        <li key={item.key} className="flex items-center justify-between gap-3 py-1.5">
          <div className="min-w-0">
            <Link to={item.to} className="link block truncate font-medium">
              {item.name}
            </Link>
            {item.hint && <div className="truncate text-[13px] leading-[18px] text-muted">{item.hint}</div>}
          </div>
          <div className="flex-none">{item.end}</div>
        </li>
      ))}
    </ul>
  );
}

export const NONE = <span className="text-muted">None</span>;

/**
 * The course's "Last changed by Dana Whitfield on Oct 30, 2026", in this app's words: who, with no
 * date, as AddedBy says it (R49, R78). With nobody, there's no line.
 */
export function WhoAndWhen({ action, person }: { action: string; person: { name: string } | null; at?: string }) {
  return person ? <p>{`${action} by ${person.name}`}</p> : null;
}

/**
 * Who added the record and who last changed it, for the foot of its details panel: this app's
 * own line (R49), such as "Added by Ana Ruiz · Last changed by Luis Ortega", or "From the
 * sample data".
 */
export function AddedAndChanged({ record }: { record: Authorship }) {
  return <AddedBy record={record} />;
}
