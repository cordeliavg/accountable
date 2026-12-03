import type { ReactNode } from "react";
import { Link } from "react-router";

/** The top of a record page: where it sits, its name, and its actions. */
export function RecordHead({
  section,
  sectionPath,
  title,
  meta,
  actions,
}: {
  section: string;
  sectionPath: string;
  title: string;
  meta?: ReactNode;
  actions: ReactNode;
}) {
  return (
    <div className="recordhead">
      <div>
        <div className="crumb">
          <Link to={sectionPath}>{section}</Link>
        </div>
        <h1>{title}</h1>
        {meta ? <div className="meta">{meta}</div> : null}
      </div>
      <div style={{ display: "flex", gap: 10 }}>{actions}</div>
    </div>
  );
}

export function PageState({ isPending, error, what }: { isPending: boolean; error: unknown; what: string }) {
  if (isPending) return <p className="loading">Loading…</p>;
  const notFound = (error as { status?: number } | null)?.status === 404;
  return (
    <div className="panel empty">
      <h2>{notFound ? `This ${what} doesn't exist` : `Couldn't load this ${what}`}</h2>
      <p>{notFound ? "It may have been deleted." : "Check that the server is running, then refresh."}</p>
    </div>
  );
}
