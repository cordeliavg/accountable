import { useDashboard, useSaveRange, useSettings } from "../api/hooks";
import { BillsMoney } from "../finance/bills/charts/MoneySection";
import { CashFlowRow } from "../finance/cashflow/CashFlowRow";
import { MoneySection } from "../finance/components/MoneySection";
import { InvoicesMoney } from "../finance/invoices/MoneySection";
import type { RangeKey } from "../api/types";
import { FollowUps } from "./dashboard/FollowUps";
import { Funnel } from "./dashboard/Funnel";
import { HeroPanel } from "./dashboard/HeroPanel";
import { PipelineStack } from "./dashboard/PipelineStack";
import { RangePicker } from "./dashboard/RangePicker";
import { RecentActivity } from "./dashboard/RecentActivity";
import { RevenueLine } from "./dashboard/RevenueLine";
import { WonLostBars } from "./dashboard/WonLostBars";

/** The dashboard (R36-R39), as in mockup D. */
export function DashboardPage() {
  const settings = useSettings();
  const range = settings.data?.dashboard_range;
  const dashboard = useDashboard(range);
  const saveRange = useSaveRange();
  const data = dashboard.data;

  if (settings.isError || dashboard.isError) {
    return (
      <div className="panel empty" role="alert">
        <h2>Couldn't load the dashboard</h2>
        <p>Check that the server is running, then refresh.</p>
      </div>
    );
  }
  if (!data || !range) return <p className="loading">Loading the dashboard…</p>;

  return (
    <>
      <h1 className="sr-only">Dashboard</h1>
      <HeroPanel
        data={data}
        range={range}
        chart={
          <div className="heroRight">
            <div className="ph">
              <h2>Revenue won by month</h2>
              <RangePicker value={range} onChange={(r: RangeKey) => saveRange.mutate(r)} />
            </div>
            <RevenueLine data={data} />
          </div>
        }
      />
      <div className="grid3">
        <PipelineStack data={data.pipeline} />
        <Funnel steps={data.funnel} />
        <WonLostBars months={data.months} />
      </div>
      <div className="grid2">
        <FollowUps items={data.follow_ups} />
        <RecentActivity entries={data.recent_activity} />
      </div>
      {/* Below the dashboard's own part: the cash flow, then what's owed both ways (R224). */}
      <div className="finance">
        <MoneySection lead={<CashFlowRow />}>
          <InvoicesMoney />
          <BillsMoney />
        </MoneySection>
      </div>
    </>
  );
}
