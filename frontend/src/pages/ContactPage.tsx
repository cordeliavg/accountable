import { useId, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { Switch } from "radix-ui";
import { LateBadge } from "../components/Badge";
import { DeleteDialog } from "../components/DeleteDialog";
import { Money } from "../components/Money";
import { StagePill } from "../components/StagePill";
import { StatusPill } from "../components/StatusPill";
import { Timeline } from "../components/Timeline";
import { ActivityForm } from "../components/forms/ActivityForm";
import { ContactForm } from "../components/forms/ContactForm";
import { DealForm } from "../components/forms/DealForm";
import { useContact } from "../api/hooks";
import { AddedBy } from "../components/AddedBy";
import { formatDate } from "../lib/format";
import { PageState, RecordHead } from "./RecordShell";

export function ContactPage() {
  const id = Number(useParams().id);
  const navigate = useNavigate();
  const [dealActivity, setDealActivity] = useState(true);
  const switchId = useId();
  const contact = useContact(id, dealActivity);
  const [dialog, setDialog] = useState<"edit" | "delete" | "log" | "deal" | null>(null);
  const close = (open: boolean) => !open && setDialog(null);

  if (!contact.data) return <PageState isPending={contact.isPending} error={contact.error} what="contact" />;
  const c = contact.data;

  return (
    <>
      <RecordHead
        section="Contacts"
        sectionPath="/contacts"
        title={c.name}
        meta={
          <>
            <StatusPill status={c.status} />
            {c.job_title ? <span>{c.job_title}</span> : null}
            {c.organization ? (
              <span>
                at <Link to={`/organizations/${c.organization.id}`}>{c.organization.name}</Link>
              </span>
            ) : null}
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
          <section className="panel" aria-labelledby="contact-details">
            <div className="ph">
              <h2 id="contact-details">Details</h2>
            </div>
            <dl className="details">
              <dt>Email</dt>
              <dd>{c.email ? <a href={`mailto:${c.email}`}>{c.email}</a> : "–"}</dd>
              <dt>Phone</dt>
              <dd className="mono">{c.phone ?? "–"}</dd>
              <dt>Job title</dt>
              <dd>{c.job_title ?? "–"}</dd>
              <dt>Organization</dt>
              <dd>
                {c.organization ? (
                  <Link to={`/organizations/${c.organization.id}`}>{c.organization.name}</Link>
                ) : (
                  "No organization"
                )}
              </dd>
              <dt>Status</dt>
              <dd>
                <StatusPill status={c.status} />
              </dd>
              <dt>Added</dt>
              <dd>{formatDate(c.created_at.slice(0, 10))}</dd>
            </dl>
            <AddedBy record={c} />
          </section>
          <section className="panel" aria-labelledby="contact-deals">
            <div className="ph">
              <h2 id="contact-deals">Deals ({c.deals.length})</h2>
              <button className="btn secondary" onClick={() => setDialog("deal")}>
                Add deal
              </button>
            </div>
            {c.deals.length === 0 ? (
              <p className="emptyline">{c.name} isn't the main contact on any deal.</p>
            ) : (
              <ul className="linked">
                {c.deals.map((d) => (
                  <li key={d.id}>
                    <div className="lt">
                      <Link to={`/deals/${d.id}`}>{d.name}</Link>
                      <span>{d.organization?.name ?? "No organization"}</span>
                    </div>
                    <div className="rt">
                      {d.late ? <LateBadge /> : null}
                      <Money cents={d.value_cents} withCents />
                      <StagePill stage={d.stage} />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
        <section className="panel" aria-labelledby="contact-timeline">
          <div className="ph">
            <h2 id="contact-timeline">Timeline</h2>
            <div style={{ display: "flex", gap: 16, alignItems: "center" }}>
              <label className="switchrow" htmlFor={switchId}>
                <Switch.Root id={switchId} className="switch" checked={dealActivity} onCheckedChange={setDealActivity}>
                  <Switch.Thumb className="thumb" />
                </Switch.Root>
                Show deal activity
              </label>
              <button className="btn" onClick={() => setDialog("log")}>
                Log activity
              </button>
            </div>
          </div>
          <Timeline
            entries={c.timeline}
            showDeal
            empty={dealActivity ? "Nothing logged yet." : "Nothing logged outside deals yet."}
          />
        </section>
      </div>
      <ContactForm open={dialog === "edit"} onOpenChange={close} contact={c} />
      <ActivityForm open={dialog === "log"} onOpenChange={close} contact={{ id: c.id, name: c.name }} />
      <DealForm
        open={dialog === "deal"}
        onOpenChange={close}
        defaults={{ organization: c.organization ?? undefined, main_contact: { id: c.id, name: c.name } }}
      />
      <DeleteDialog
        kind="contacts"
        id={c.id}
        name={c.name}
        open={dialog === "delete"}
        onOpenChange={close}
        onDeleted={() => navigate("/contacts")}
      />
    </>
  );
}
