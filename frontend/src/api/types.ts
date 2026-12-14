import type { StageKey, StatusKey } from "../lib/stages";

export type { StageKey, StatusKey };
export type Ref = { id: number; name: string };
/** A person, shown by display name or else email (R48). */
export type PersonRef = { id: string; name: string };
/** Who added a record and who last changed it; null for the sample data (R49). */
export type Who = { created_by: PersonRef | null; updated_by: PersonRef | null };
export type RangeKey = "3m" | "6m" | "12m" | "ytd";
export type Theme = "light" | "dark" | "system";

export interface Settings {
  dashboard_range: RangeKey;
  theme: Theme;
}
export type ActivityKind = "note" | "call" | "email";
export type RecordKind = "organizations" | "contacts" | "deals";

export interface Page<T> {
  items: T[];
  total: number;
  page: number;
  page_size: number;
}

export interface Stage {
  key: StageKey;
  name: string;
  probability: number;
  closed: boolean;
}

export interface OrganizationRow {
  id: number;
  name: string;
  website: string | null;
  industry: string | null;
  contacts_count: number;
  deals_count: number;
  open_value_cents: number;
  created_at: string;
}

export interface DealSummary {
  id: number;
  name: string;
  stage: StageKey;
  value_cents: number;
  probability: number;
  close_date: string | null;
  late: boolean;
  main_contact?: Ref | null;
  organization?: Ref | null;
}

export interface Organization extends Who {
  id: number;
  name: string;
  website: string | null;
  industry: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
  contacts: { id: number; name: string; email: string | null; job_title: string | null; status: StatusKey }[];
  deals: DealSummary[];
}

export interface ContactRow {
  id: number;
  name: string;
  email: string | null;
  phone: string | null;
  job_title: string | null;
  status: StatusKey;
  organization: Ref | null;
  created_at: string;
}

export interface TimelineEntry extends Who {
  id: number;
  kind: ActivityKind | "stage_change" | "status_change";
  description: string | null;
  details: Record<string, unknown> | null;
  contact: Ref | null;
  deal: (Ref & { stage: StageKey }) | null;
  occurred_at: string;
  follow_up_date: string | null;
  follow_up_done: boolean;
  created_at: string;
  updated_at: string;
}

export interface FollowUp extends TimelineEntry {
  overdue: boolean;
}

export interface Contact extends Omit<ContactRow, "created_at">, Who {
  created_at: string;
  updated_at: string;
  deals: DealSummary[];
  deal_activity: boolean;
  timeline: TimelineEntry[];
}

export interface DealRow extends Who {
  id: number;
  name: string;
  organization: Ref | null;
  main_contact: Ref | null;
  stage: StageKey;
  value_cents: number;
  probability: number;
  close_date: string | null;
  late: boolean;
  position: number;
  created_at: string;
  updated_at: string;
}

export interface Deal extends DealRow {
  timeline: TimelineEntry[];
}

export interface PipelineColumn {
  stage: StageKey;
  name: string;
  probability: number;
  closed: boolean;
  count: number;
  value_cents: number;
  expected_cents: number;
  deals: DealRow[];
}

export interface Pipeline {
  columns: PipelineColumn[];
  open: { count: number; value_cents: number; expected_cents: number };
  closed_since: string;
}

export interface DeleteEffects {
  contacts: number;
  deals: number;
  activities: number;
  activities_without_link: number;
  linked_records: number;
  deals_losing_contact: Ref[];
  /** Why this choice can't go ahead, such as a deal it would delete having quotes, or null (R97). */
  refused: string | null;
}

/** How many records of one kind, such as quotes, hold a record, so it can't be deleted (R97). */
export interface Holding {
  noun: string;
  count: number;
}

export interface Links {
  kind: "organization" | "contact" | "deal";
  id: number;
  name: string;
  /** A linked deal says what holds it, if anything does, so it can't be ticked (R97). */
  groups: { contacts: Ref[]; deals: (Ref & { held_by: Holding[] })[]; activities: Ref[] };
  has_links: boolean;
  /** What holds the record itself, such as a deal's quotes (R97). */
  held_by: Holding[];
  effects: { all: DeleteEffects; only: DeleteEffects };
}

export type DeleteMode = "all" | "only" | "some";
export interface DeleteChoice {
  mode: DeleteMode;
  delete_ids?: { contacts?: number[]; deals?: number[]; activities?: number[] };
}
export interface DeleteResult extends DeleteEffects {
  kind: string;
  id: number;
  name: string;
}

export interface Dashboard {
  range: RangeKey;
  start: string;
  end: string;
  today: string;
  revenue_won_cents: number;
  previous_revenue_won_cents: number;
  revenue_change: number | null;
  deals_won: number;
  previous_deals_won: number;
  deals_won_change: number;
  deals_lost: number;
  win_rate: number | null;
  previous_win_rate: number | null;
  win_rate_change_points: number | null;
  months: { month: string; revenue_won_cents: number; won: number; lost: number }[];
  funnel: { stage: StageKey; count: number; value_cents: number; carried_on: number | null }[];
  pipeline: {
    stages: { stage: StageKey; count: number; value_cents: number; expected_cents: number; probability: number }[];
    count: number;
    value_cents: number;
    expected_cents: number;
  };
  follow_ups: FollowUp[];
  recent_activity: TimelineEntry[];
}

export interface ListParams {
  q?: string;
  sort?: string;
  order?: "asc" | "desc";
  page?: number;
  status?: StatusKey;
  stage?: StageKey;
}

// The Copilot (R57-R66)

export type CopilotProblem = { code: string; message: string };

/** GET /api/copilot/status: whether the Copilot is ready, and what's left on its key (R64, R65). */
export interface CopilotStatus {
  model: string;
  key_set: boolean;
  free_requests: { remaining: number; limit: number } | null;
  credit: { remaining_cents: number; limit_cents: number } | null;
  warnings: string[];
  error: CopilotProblem | null;
}

/** A record an answer is based on, linked to its page (R60). */
export interface CopilotRecord {
  kind: "organization" | "contact" | "deal" | "product" | "quote" | "invoice" | "bill";
  id: number;
  name: string;
  line: string | null;
  stage: StageKey | null;
}

/** One field a change card changes: its current value ("from", null when it's new) and its new one. */
export interface CopilotField {
  label: string;
  from: string | null;
  to: string;
  mono: boolean;
}

/** A change waiting for the person to confirm it (R61). `change` is the signed change to send back. */
export interface CopilotCard {
  title: string;
  record: { kind: CopilotRecord["kind"]; id: number; name: string } | null;
  fields: CopilotField[];
  notes: string[];
  summary: string;
  change: string;
}

/** A message of the conversation as the backend takes it back with the next question. */
export interface CopilotMessage {
  role: "user" | "assistant" | "tool" | "app";
  content?: string | null;
  tool_calls?: unknown[];
  tool_call_id?: string;
}

export type CopilotStepState = "running" | "done" | "failed";

/** One JSON line of POST /api/copilot/messages's stream. */
export type CopilotEvent =
  | { type: "step"; id: number; label: string; state: CopilotStepState }
  | { type: "card"; card: CopilotCard }
  | {
      type: "answer";
      text: string;
      based_on: CopilotRecord[];
      looked_up: boolean;
      model: string;
      history: CopilotMessage[];
    }
  | ({ type: "error" } & CopilotProblem);
