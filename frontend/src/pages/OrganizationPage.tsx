import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { LateBadge } from "../components/Badge";
import { DeleteDialog } from "../components/DeleteDialog";
import { Money } from "../components/Money";
import { StagePill } from "../components/StagePill";
import { StatusPill } from "../components/StatusPill";
import { ContactForm } from "../components/forms/ContactForm";
import { DealForm } from "../components/forms/DealForm";
import { OrganizationForm } from "../components/forms/OrganizationForm";
import { useOrganization } from "../api/hooks";
import { formatDate } from "../lib/format";
import { AddedBy } from "../components/AddedBy";
import { BillsPanel } from "../finance/bills/BillsPanel";
import { OrganizationInvoices } from "../finance/invoices/panels";
import { organizationQuotesPanel } from "../finance/quotes/panels";
import { PageState, RecordHead } from "./RecordShell";

export function OrganizationPage() {
  const id = Number(useParams().id);
  const navigate = useNavigate();
  const org = useOrganization(id);
  const [dialog, setDialog] = useState<"edit" | "delete" | "contact" | "deal" | null>(null);
  const close = (open: boolean) => !open && setDialog(null);

  if (!org.data) return <PageState isPending={org.isPending} error={org.error} what="organization" />;
  const o = org.data;
  const website = o.website ? (/^https?:\/\//.test(o.website) ? o.website : `https://${o.website}`) : null;

  return (
    <>
      <RecordHead
        section="Organizations"
        sectionPath="/organizations"
        title={o.name}
        meta={o.industry ? <span>{o.industry}</span> : null}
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
        <section className="panel" aria-labelledby="org-details">
          <div className="ph">
            <h2 id="org-details">Details</h2>
          </div>
          <dl className="details">
            <dt>Website</dt>
            <dd>
              {website ? (
                <a href={website} target="_blank" rel="noreferrer">
                  {o.website}
                </a>
              ) : (
                "–"
              )}
            </dd>
            <dt>Industry</dt>
            <dd>{o.industry ?? "–"}</dd>
            <dt>Notes</dt>
            <dd style={{ whiteSpace: "pre-wrap" }}>{o.notes ?? "–"}</dd>
            <dt>Added</dt>
            <dd>{formatDate(o.created_at.slice(0, 10))}</dd>
          </dl>
          <AddedBy record={o} />
        </section>
        <div className="stack16">
          <section className="panel" aria-labelledby="org-contacts">
            <div className="ph">
              <h2 id="org-contacts">Contacts ({o.contacts.length})</h2>
              <button className="btn secondary" onClick={() => setDialog("contact")}>
                Add contact
              </button>
            </div>
            {o.contacts.length === 0 ? (
              <p className="emptyline">No contacts at {o.name} yet.</p>
            ) : (
              <ul className="linked">
                {o.contacts.map((c) => (
                  <li key={c.id}>
                    <div className="lt">
                      <Link to={`/contacts/${c.id}`}>{c.name}</Link>
                      <span>{[c.job_title, c.email].filter(Boolean).join(" · ")}</span>
                    </div>
                    <StatusPill status={c.status} />
                  </li>
                ))}
              </ul>
            )}
          </section>
          <section className="panel" aria-labelledby="org-deals">
            <div className="ph">
              <h2 id="org-deals">Deals ({o.deals.length})</h2>
              <button className="btn secondary" onClick={() => setDialog("deal")}>
                Add deal
              </button>
            </div>
            {o.deals.length === 0 ? (
              <p className="emptyline">No deals with {o.name} yet.</p>
            ) : (
              <ul className="linked">
                {o.deals.map((d) => (
                  <li key={d.id}>
                    <div className="lt">
                      <Link to={`/deals/${d.id}`}>{d.name}</Link>
                      <span>
                        {d.main_contact ? d.main_contact.name : "No main contact"} · closes {formatDate(d.close_date)}
                      </span>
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
          {/* The quotes on its deals, after them (R16, R101). */}
          <organizationQuotesPanel.Panel record={{ id: o.id, name: o.name }} />
          {/* Its invoices, after the quotes (R113). */}
          <OrganizationInvoices record={{ id: o.id, name: o.name }} />
          {/* The bills it has sent as a supplier, after its invoices (R140). */}
          <BillsPanel record={{ id: o.id, name: o.name }} />
        </div>
      </div>
      <OrganizationForm open={dialog === "edit"} onOpenChange={close} organization={o} />
      <ContactForm open={dialog === "contact"} onOpenChange={close} organizationId={o.id} />
      <DealForm open={dialog === "deal"} onOpenChange={close} defaults={{ organization: { id: o.id, name: o.name } }} />
      <DeleteDialog
        kind="organizations"
        id={o.id}
        name={o.name}
        open={dialog === "delete"}
        onOpenChange={close}
        onDeleted={() => navigate("/organizations")}
      />
    </>
  );
}
