import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { LateBadge } from "../components/Badge";
import { DeleteDialog } from "../components/DeleteDialog";
import { Money } from "../components/Money";
import { StagePill } from "../components/StagePill";
import { Timeline } from "../components/Timeline";
import { ActivityForm } from "../components/forms/ActivityForm";
import { DealForm } from "../components/forms/DealForm";
import { useDeal } from "../api/hooks";
import { formatDate } from "../lib/format";
import { isClosed } from "../lib/stages";
import { AddedBy } from "../components/AddedBy";
import { DealInvoices } from "../finance/invoices/panels";
import { dealQuotesPanel } from "../finance/quotes/panels";
import { PageState, RecordHead } from "./RecordShell";

export function DealPage() {
  const id = Number(useParams().id);
  const navigate = useNavigate();
  const deal = useDeal(id);
  const [dialog, setDialog] = useState<"edit" | "delete" | "log" | null>(null);
  const close = (open: boolean) => !open && setDialog(null);

  if (!deal.data) return <PageState isPending={deal.isPending} error={deal.error} what="deal" />;
  const d = deal.data;
  const closed = isClosed(d.stage);

  return (
    <>
      <RecordHead
        section="Deals"
        sectionPath="/deals"
        title={d.name}
        meta={
          <>
            <StagePill stage={d.stage} />
            {d.organization ? (
              <Link to={`/organizations/${d.organization.id}`}>{d.organization.name}</Link>
            ) : (
              <span>No organization</span>
            )}
            {d.late ? <LateBadge /> : null}
          </>
        }
        actions={
          <>
            <button className="btn secondary" onClick={() => setDialog("edit")}>
              Edit
            </button>
            <button className="btn secondary" onClick={() => setDialog("delete")}>
              Delete
            </button>
          </>
        }
      />
      <div className="recordgrid">
        <div className="stack16">
          <section className="panel" aria-labelledby="deal-details">
            <div className="ph">
              <h2 id="deal-details">Details</h2>
            </div>
            <dl className="details">
              <dt>Organization</dt>
              <dd>
                {d.organization ? (
                  <Link to={`/organizations/${d.organization.id}`}>{d.organization.name}</Link>
                ) : (
                  "No organization"
                )}
              </dd>
              <dt>Main contact</dt>
              <dd>
                {d.main_contact ? (
                  <Link to={`/contacts/${d.main_contact.id}`}>{d.main_contact.name}</Link>
                ) : (
                  "No main contact"
                )}
              </dd>
              <dt>Stage</dt>
              <dd>
                <StagePill stage={d.stage} />
              </dd>
              <dt>Value</dt>
              <dd>
                <Money cents={d.value_cents} withCents />
              </dd>
              <dt>Probability</dt>
              <dd className="mono">{d.probability}%</dd>
              <dt>Expected revenue</dt>
              <dd>
                <Money cents={Math.round((d.value_cents * d.probability) / 100)} withCents />
              </dd>
              <dt>{closed ? "Closed" : "Expected close"}</dt>
              <dd>
                <span className="mono">{formatDate(d.close_date)}</span> {d.late ? <LateBadge /> : null}
              </dd>
              <dt>Added</dt>
              <dd>{formatDate(d.created_at.slice(0, 10))}</dd>
            </dl>
            <AddedBy record={d} />
          </section>
          {/* The deal's quotes, after its details (R18, R101). */}
          <dealQuotesPanel.Panel record={{ id: d.id, name: d.name, stage: d.stage }} />
          {/* Its invoices, after the quotes (R113). */}
          <DealInvoices record={{ id: d.id, name: d.name, stage: d.stage }} />
        </div>
        <section className="panel" aria-labelledby="deal-timeline">
          <div className="ph">
            <h2 id="deal-timeline">Timeline</h2>
            <button className="btn" onClick={() => setDialog("log")}>
              Log activity
            </button>
          </div>
          <Timeline entries={d.timeline} />
        </section>
      </div>
      <DealForm open={dialog === "edit"} onOpenChange={close} deal={d} />
      <ActivityForm
        open={dialog === "log"}
        onOpenChange={close}
        deal={{ id: d.id, name: d.name, main_contact: d.main_contact }}
      />
      <DeleteDialog
        kind="deals"
        id={d.id}
        name={d.name}
        open={dialog === "delete"}
        onOpenChange={close}
        onDeleted={() => navigate("/deals")}
      />
    </>
  );
}
