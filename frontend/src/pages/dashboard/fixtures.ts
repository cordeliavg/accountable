import type { Dashboard } from "../../api/types";

export const emptyDashboard: Dashboard = {
  range: "6m",
  start: "2026-07-01",
  end: "2026-12-31",
  today: "2026-12-02",
  revenue_won_cents: 0,
  previous_revenue_won_cents: 0,
  revenue_change: null,
  deals_won: 0,
  previous_deals_won: 0,
  deals_won_change: 0,
  deals_lost: 0,
  win_rate: null,
  previous_win_rate: null,
  win_rate_change_points: null,
  months: ["2026-07", "2026-08", "2026-09", "2026-10", "2026-11", "2026-12"].map((month) => ({
    month,
    revenue_won_cents: 0,
    won: 0,
    lost: 0,
  })),
  funnel: (["new", "qualified", "proposal", "negotiation", "won"] as const).map((stage) => ({
    stage,
    count: 0,
    value_cents: 0,
    carried_on: null,
  })),
  pipeline: {
    stages: (["new", "qualified", "proposal", "negotiation"] as const).map((stage, i) => ({
      stage,
      count: 0,
      value_cents: 0,
      expected_cents: 0,
      probability: [10, 25, 50, 75][i],
    })),
    count: 0,
    value_cents: 0,
    expected_cents: 0,
  },
  follow_ups: [],
  recent_activity: [],
};
