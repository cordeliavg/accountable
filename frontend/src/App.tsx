import type { ReactNode } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router";
import { useSettings } from "./api/hooks";
import { useSession } from "./auth/SessionProvider";
import { SignInScreen } from "./auth/SignInScreen";
import { useTheme } from "./lib/useTheme";
import { TopBar } from "./components/TopBar";
import { ServerStatus } from "./components/ServerStatus";
import { Placeholder } from "./pages/Placeholder";
import { DashboardPage } from "./pages/DashboardPage";
import { OrganizationsPage } from "./pages/OrganizationsPage";
import { OrganizationPage } from "./pages/OrganizationPage";
import { ContactsPage } from "./pages/ContactsPage";
import { ContactPage } from "./pages/ContactPage";
import { DealsPage } from "./pages/DealsPage";
import { DealPage } from "./pages/DealPage";
import { PipelinePage } from "./pages/PipelinePage";
import { Products } from "./finance/products/pages/Products";
import { Product } from "./finance/products/pages/Product";
import { SettingsPage } from "./finance/company/SettingsPage";
import { SampleInvoice } from "./finance/invoices/SampleInvoice";
import { Bill } from "./finance/bills/pages/Bill";
import { Bills } from "./finance/bills/pages/Bills";
import { AgedBalances } from "./finance/aging/AgedBalances";
import { BalanceSheet } from "./finance/books/pages/BalanceSheet";
import { Journal } from "./finance/books/pages/Journal";
import { ProfitAndLoss } from "./finance/books/pages/ProfitAndLoss";
import { LedgerPage } from "./finance/books/pages/Ledger";
import { Invoice } from "./finance/invoices/pages/Invoice";
import { Invoices } from "./finance/invoices/pages/Invoices";
import { QuoteInvoiceButton, QuoteInvoiceLine } from "./finance/invoices/QuoteInvoice";
import { NewDraft, Quote } from "./finance/quotes/pages/Quote";
import { Quotes } from "./finance/quotes/pages/Quotes";
import { CopilotPanel } from "./copilot/CopilotPanel";
import { CopilotProvider, useCopilot } from "./copilot/CopilotProvider";

/**
 * Signed out, every address shows the sign-in screen; after signing in, the same address
 * shows its page, since it never changed (R46).
 */
export function App() {
  const { status } = useSession();
  if (status === "loading") return null;
  if (status === "signed_out") return <SignedOut />;
  return <SignedInApp />;
}

/** The sign-in screen follows the browser's copy of the theme, or the device's setting (R51). */
function SignedOut() {
  useTheme(undefined);
  return <SignInScreen />;
}

function SignedInApp() {
  useTheme(useSettings().data?.theme);
  return (
    <CopilotProvider>
      <Workspace />
    </CopilotProvider>
  );
}

/** A books page copied from the course (src/finance), inside what its styles need. */
function Books({ page }: { page: ReactNode }) {
  return <div className="finance">{page}</div>;
}

/** A record's own page, which fits beside the Copilot panel; the dashboard, tables and board don't. */
const RECORD_PAGE = /^\/(organizations|contacts|deals|products|quotes|invoices|bills)\/[^/]+/;

/** The page, and the Copilot panel beside it when it's open; the page narrows to make room (R57). */
function Workspace() {
  const { open } = useCopilot();
  const wide = !RECORD_PAGE.test(useLocation().pathname);
  return (
    <>
      <TopBar />
      <div className={open ? "workspace copilot-open" : "workspace"}>
        <main className={wide ? "page wide" : "page"}>
          <ServerStatus />
          <Routes>
            <Route path="/" element={<DashboardPage />} />
            <Route path="/organizations" element={<OrganizationsPage />} />
            <Route path="/organizations/:id" element={<OrganizationPage />} />
            <Route path="/contacts" element={<ContactsPage />} />
            <Route path="/contacts/:id" element={<ContactPage />} />
            <Route path="/deals" element={<DealsPage />} />
            <Route path="/deals/:id" element={<DealPage />} />
            <Route path="/pipeline" element={<PipelinePage />} />
            <Route path="/products" element={<Books page={<Products />} />} />
            <Route path="/products/:id" element={<Books page={<Product />} />} />
            <Route path="/quotes" element={<Books page={<Quotes />} />} />
            <Route path="/quotes/new" element={<Books page={<NewDraft />} />} />
            <Route
              path="/quotes/:id"
              element={<Books page={<Quote invoice={{ Button: QuoteInvoiceButton, Line: QuoteInvoiceLine }} />} />}
            />
            <Route path="/invoices" element={<Books page={<Invoices />} />} />
            <Route path="/invoices/:id" element={<Books page={<Invoice />} />} />
            <Route path="/bills" element={<Books page={<Bills />} />} />
            <Route path="/bills/:id" element={<Books page={<Bill />} />} />
            {/* The Accounting pages (R128), and each account's ledger. */}
            <Route path="/accounting" element={<Navigate to="/accounting/profit-and-loss" replace />} />
            <Route path="/accounting/profit-and-loss" element={<Books page={<ProfitAndLoss />} />} />
            <Route path="/accounting/balance-sheet" element={<Books page={<BalanceSheet />} />} />
            <Route path="/accounting/journal" element={<Books page={<Journal />} />} />
            <Route path="/accounting/aged-balances" element={<Books page={<AgedBalances />} />} />
            <Route path="/accounting/accounts/:key" element={<Books page={<LedgerPage />} />} />
            <Route path="/settings" element={<Books page={<SettingsPage preview={SampleInvoice} />} />} />
            <Route path="*" element={<Placeholder title="Page not found" />} />
          </Routes>
        </main>
        {open && <CopilotPanel />}
      </div>
    </>
  );
}
