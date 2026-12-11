/**
 * The Quotes panels on a deal's page and an organization's (R101), copied from the course and
 * drawn with this app's panel markup (styles/app.css: `.panel`, `.ph`, `.linked`), since they sit
 * beside the CRM page's own panels. What they list and say is the course's.
 */
import { useId, type ReactNode } from "react";
import { Link } from "react-router";

import { Money } from "../../components/Money";
import { LoadFailed } from "../components/LoadFailed";
import type { RecordPanel } from "../components/RecordLayout";
import { isOpen } from "../crm/deals";
import type { DealDetail, OrganizationDetail } from "../crm/queries";
import { useToday } from "../lib/useToday";
import { useQuotes, type QuoteFilter } from "./queries";
import { shownStatus } from "./status";
import { QuoteStatusChip } from "./StatusChip";

type ListProps = {
  filter: QuoteFilter;
  /** The deal's name under each quote, on an organization's panel, whose quotes come from several deals. */
  withDeal?: boolean;
};

/** The quotes, newest first, each with its number, status chip and value, opening its page (Q36, Q37). */
function QuoteList({ filter, withDeal }: ListProps) {
  const quotes = useQuotes(filter);
  const today = useToday();
  if (!quotes.data) return <LoadFailed error={quotes.error} onRetry={() => quotes.refetch()} />;
  if (quotes.data.length === 0) return <p className="emptyline">No quotes yet.</p>;
  return (
    <ul className="linked">
      {quotes.data.map((row) => (
        <li key={row.id}>
          <div className="lt">
            {/* A number, so in JetBrains Mono, as it is in the table and on the quote (Q33). */}
            <Link to={`/quotes/${row.id}`} className="mono">
              {row.number}
            </Link>
            {withDeal ? <span>{row.deal_name}</span> : null}
          </div>
          <div className="rt">
            <Money cents={row.subtotal_cents} withCents />
            <QuoteStatusChip status={shownStatus(row, today)} />
          </div>
        </li>
      ))}
    </ul>
  );
}

function QuotesPanel({ action, children }: { action?: ReactNode; children: ReactNode }) {
  const heading = useId();
  return (
    <section className="panel" aria-labelledby={heading}>
      <div className="ph">
        <h2 id={heading}>Quotes</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

function DealQuotes({ record }: { record: DealDetail }) {
  const open = isOpen(record.stage);
  const newQuote = open && (
    <Link to={`/quotes/new?deal=${record.id}`} className="btn secondary">
      New quote
    </Link>
  );
  return (
    <QuotesPanel action={newQuote}>
      <QuoteList filter={{ deal_id: record.id }} />
      {!open && <p className="emptyline">Quotes can be added while the deal is open.</p>}
    </QuotesPanel>
  );
}

/** A quote starts from a deal, so an organization's panel has no New quote (Q37). */
function OrganizationQuotes({ record }: { record: OrganizationDetail }) {
  return (
    <QuotesPanel>
      <QuoteList filter={{ organization_id: record.id }} withDeal />
    </QuotesPanel>
  );
}

export const dealQuotesPanel: RecordPanel<DealDetail> = { name: "quotes", Panel: DealQuotes };
export const organizationQuotesPanel: RecordPanel<OrganizationDetail> = { name: "quotes", Panel: OrganizationQuotes };
