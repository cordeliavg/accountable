/** TanStack Query hooks for each endpoint. */
import { keepPreviousData, useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { api, errorMessage, queryString } from "./client";
import type {
  ActivityKind,
  Contact,
  ContactRow,
  Dashboard,
  Deal,
  DealRow,
  DeleteChoice,
  DeleteEffects,
  DeleteResult,
  Links,
  ListParams,
  Organization,
  OrganizationRow,
  Page,
  Pipeline,
  RangeKey,
  RecordKind,
  Settings,
  Stage,
  StageKey,
  StatusKey,
  TimelineEntry,
} from "./types";

/** After any change, everything but the stage list may be out of date (R39). */
export function refreshAfterChange(queryClient: QueryClient) {
  return queryClient.invalidateQueries({ predicate: (query) => query.queryKey[0] !== "stages" });
}

function useChange<TVariables, TResult>(run: (variables: TVariables) => Promise<TResult>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: run,
    onSuccess: () => refreshAfterChange(queryClient),
  });
}

// Reading

export function useStages() {
  return useQuery({
    queryKey: ["stages"],
    queryFn: () => api<Stage[]>("/api/stages"),
    staleTime: Infinity,
  });
}

function listQuery<T>(kind: RecordKind, params: ListParams) {
  return {
    queryKey: [kind, params],
    queryFn: () => api<Page<T>>(`/api/${kind}${queryString({ ...params })}`),
    placeholderData: keepPreviousData,
  };
}

export const useOrganizations = (params: ListParams) => useQuery(listQuery<OrganizationRow>("organizations", params));
export const useContacts = (params: ListParams) => useQuery(listQuery<ContactRow>("contacts", params));
export const useDeals = (params: ListParams) => useQuery(listQuery<DealRow>("deals", params));

export function useOrganization(id: number) {
  return useQuery({ queryKey: ["organization", id], queryFn: () => api<Organization>(`/api/organizations/${id}`) });
}

export function useContact(id: number, dealActivity: boolean) {
  return useQuery({
    queryKey: ["contact", id, dealActivity],
    queryFn: () => api<Contact>(`/api/contacts/${id}${queryString({ deal_activity: dealActivity })}`),
    placeholderData: keepPreviousData,
  });
}

export function useDeal(id: number) {
  return useQuery({ queryKey: ["deal", id], queryFn: () => api<Deal>(`/api/deals/${id}`) });
}

export function usePipeline() {
  return useQuery({ queryKey: ["pipeline"], queryFn: () => api<Pipeline>("/api/pipeline") });
}

export function useSettings() {
  return useQuery({ queryKey: ["settings"], queryFn: () => api<Settings>("/api/settings") });
}

export function useDashboard(range: RangeKey | undefined) {
  return useQuery({
    queryKey: ["dashboard", range],
    queryFn: () => api<Dashboard>(`/api/dashboard${queryString({ range })}`),
    enabled: range !== undefined,
    placeholderData: keepPreviousData,
  });
}

/** Every row of a list, 100 at a time (the most the API gives in one page). */
async function allPages<T>(path: string, params: Record<string, string | number>): Promise<T[]> {
  const first = await api<Page<T>>(`${path}${queryString({ ...params, page_size: 100 })}`);
  const pages = Math.ceil(first.total / 100);
  const rest = await Promise.all(
    Array.from({ length: Math.max(0, pages - 1) }, (_, i) =>
      api<Page<T>>(`${path}${queryString({ ...params, page_size: 100, page: i + 2 })}`),
    ),
  );
  return [first, ...rest].flatMap((p) => p.items);
}

/** Options for the organization picker in forms. */
export function useOrganizationOptions() {
  return useQuery({
    queryKey: ["organizations", "options"],
    queryFn: async () =>
      (await allPages<OrganizationRow>("/api/organizations", { sort: "name" })).map((o) => ({
        id: o.id,
        name: o.name,
      })),
  });
}

/** Every contact of one organization, for the deal form's main-contact list. None until one is chosen. */
export function useOrganizationContacts(organizationId: number | null) {
  return useQuery({
    queryKey: ["contacts", "of", organizationId],
    queryFn: () => allPages<ContactRow>("/api/contacts", { organization_id: organizationId!, sort: "name" }),
    enabled: organizationId !== null,
  });
}

export function useLinks(kind: RecordKind, id: number, enabled: boolean) {
  return useQuery({
    queryKey: ["links", kind, id],
    queryFn: () => api<Links>(`/api/${kind}/${id}/links`),
    enabled,
    staleTime: 0,
  });
}

export function useDeletePreview(kind: RecordKind, id: number, choice: DeleteChoice, enabled: boolean) {
  return useQuery({
    queryKey: ["links", kind, id, "preview", choice],
    queryFn: () =>
      api<DeleteEffects>(`/api/${kind}/${id}/delete`, { method: "POST", body: { ...choice, dry_run: true } }),
    enabled,
    placeholderData: keepPreviousData,
  });
}

// Changing

export interface OrganizationInput {
  name: string;
  website?: string | null;
  industry?: string | null;
  notes?: string | null;
}
export interface ContactInput {
  name: string;
  email?: string | null;
  phone?: string | null;
  job_title?: string | null;
  organization_id?: number | null;
  status?: StatusKey;
}
export interface DealInput {
  name: string;
  organization_id: number | null;
  main_contact_id?: number | null;
  stage: StageKey;
  value_cents: number;
  probability?: number | null;
  close_date?: string | null;
}
export interface ActivityInput {
  kind: ActivityKind;
  description: string;
  contact_id?: number | null;
  deal_id?: number | null;
  occurred_at?: string | null;
  follow_up_date?: string | null;
  follow_up_done?: boolean;
  also_on_contact?: boolean;
}

export const useSaveOrganization = (id?: number) =>
  useChange((body: OrganizationInput) =>
    id
      ? api<Organization>(`/api/organizations/${id}`, { method: "PATCH", body })
      : api<Organization>("/api/organizations", { method: "POST", body }),
  );

export const useSaveContact = (id?: number) =>
  useChange((body: ContactInput) =>
    id
      ? api<Contact>(`/api/contacts/${id}`, { method: "PATCH", body })
      : api<Contact>("/api/contacts", { method: "POST", body }),
  );

export const useSaveDeal = (id?: number) =>
  useChange((body: DealInput) =>
    id ? api<Deal>(`/api/deals/${id}`, { method: "PATCH", body }) : api<Deal>("/api/deals", { method: "POST", body }),
  );

export const useSaveActivity = (id?: number) =>
  useChange((body: Partial<ActivityInput>) =>
    id
      ? api<TimelineEntry>(`/api/activities/${id}`, { method: "PATCH", body })
      : api<TimelineEntry>("/api/activities", { method: "POST", body }),
  );

export const useDeleteActivity = () =>
  useChange((id: number) => api<void>(`/api/activities/${id}`, { method: "DELETE" }));

export const useMarkDone = () =>
  useChange(({ id, done }: { id: number; done: boolean }) =>
    api<TimelineEntry>(`/api/activities/${id}`, { method: "PATCH", body: { follow_up_done: done } }),
  );

const SINGULAR: Record<RecordKind, string> = { organizations: "organization", contacts: "contact", deals: "deal" };

/**
 * After a delete, refresh everything except the deleted record's own queries: asking
 * for them again would only get a 404 while the dialog or page closes.
 */
export function useDeleteRecord(kind: RecordKind, id: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (choice: DeleteChoice) =>
      api<DeleteResult>(`/api/${kind}/${id}/delete`, { method: "POST", body: choice }),
    onSuccess: () =>
      queryClient.invalidateQueries({
        predicate: ({ queryKey }) => {
          const [first, second, third] = queryKey;
          if (first === "stages") return false;
          if (first === "links" && second === kind && third === id) return false;
          if (first === SINGULAR[kind] && second === id) return false;
          return true;
        },
      }),
  });
}

const SAVE_SETTINGS = ["save-settings"];

/**
 * The settings the server last confirmed, for each query client: what a failed save goes back
 * to. Every settings save shares it, since they queue behind one another.
 */
const confirmedSettings = new WeakMap<QueryClient, Settings>();

/**
 * Saves one of the person's settings (R51), showing it at once. The cached settings are merged,
 * not replaced, so saving the range keeps the theme and the other way round. Saves go out one
 * at a time, in order, and the settings are read again only after the last one, so a quick
 * second click is never overtaken by the first one's answer.
 *
 * A failure goes back to what the server last confirmed, but only once no later save is
 * waiting: until then the later choice stays on screen. A queued save's `onMutate` runs at the
 * click, before the saves ahead of it have answered, so the cache then isn't a saved value.
 */
function useSaveSetting<K extends keyof Settings>(key: K, failure: string) {
  const queryClient = useQueryClient();
  // This save still counts itself in these checks, so 1 means it's the only one.
  const isOnlySave = () => queryClient.isMutating({ mutationKey: SAVE_SETTINGS }) === 1;
  return useMutation({
    mutationKey: SAVE_SETTINGS,
    scope: { id: "settings" },
    mutationFn: (value: Settings[K]) => api<Settings>("/api/settings", { method: "PUT", body: { [key]: value } }),
    onMutate: async (value) => {
      const cached = queryClient.getQueryData<Settings>(["settings"]);
      if (isOnlySave()) {
        // With nothing loaded, as after a sign-out, there's nothing confirmed to go back to.
        if (cached) confirmedSettings.set(queryClient, cached);
        else confirmedSettings.delete(queryClient);
      }
      await queryClient.cancelQueries({ queryKey: ["settings"] });
      queryClient.setQueryData(["settings"], { ...queryClient.getQueryData<Settings>(["settings"]), [key]: value });
    },
    onSuccess: (saved) => confirmedSettings.set(queryClient, saved),
    onError: (error) => {
      const confirmed = confirmedSettings.get(queryClient);
      if (confirmed && isOnlySave()) queryClient.setQueryData(["settings"], confirmed);
      toast.error(`${failure}: ${errorMessage(error)}`);
    },
    onSettled: () => {
      if (isOnlySave()) return queryClient.invalidateQueries({ queryKey: ["settings"] });
    },
  });
}

export const useSaveRange = () => useSaveSetting("dashboard_range", "Couldn't save the range");
export const useSaveTheme = () => useSaveSetting("theme", "Couldn't save the theme");

export type { DealRow };
