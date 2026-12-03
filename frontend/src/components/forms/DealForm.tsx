import { useEffect, useEffectEvent } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { Dialog } from "../Dialog";
import { Field, FormError } from "./Field";
import { formError, showServerErrors, blankToNull } from "./serverErrors";
import { useOrganizationContacts, useOrganizationOptions, useSaveDeal, useStages } from "../../api/hooks";
import type { Deal, Ref, StageKey } from "../../api/types";
import { centsToDollars, dollarsToCents } from "../../lib/format";
import { STAGE_ORDER, isClosed } from "../../lib/stages";

const schema = z.object({
  name: z.string().trim().min(1, "Enter a name").max(200, "Use at most 200 characters"),
  organization_id: z.string().min(1, "Choose an organization"),
  main_contact_id: z.string(),
  stage: z.enum(["new", "qualified", "proposal", "negotiation", "won", "lost"], { message: "Choose a stage" }),
  value: z
    .string()
    .trim()
    .min(1, "Enter a value")
    .refine((v) => dollarsToCents(v) !== null, "Enter a value of 0 or more, in dollars and cents"),
  probability: z
    .string()
    .trim()
    .refine((v) => v === "" || (/^\d+$/.test(v) && Number(v) <= 100), "Enter a whole number from 0 to 100"),
  close_date: z.string(),
});
type Values = z.infer<typeof schema>;
const FIELDS = ["name", "organization_id", "main_contact_id", "stage", "value", "probability", "close_date"];

export type DealFormRecord = Pick<
  Deal,
  "id" | "name" | "organization" | "main_contact" | "stage" | "value_cents" | "probability" | "close_date"
>;

type Defaults = { stage?: StageKey; organization?: Ref; main_contact?: Ref };
type ProbabilityOf = (stage: StageKey) => number;

const refId = (ref: Ref | null | undefined) => String(ref?.id ?? "");

/** What the form shows when it opens: the deal being edited, or a new deal from `defaults`. */
function startValues(deal: DealFormRecord | undefined, defaults: Defaults | undefined, probabilityOf: ProbabilityOf) {
  if (!deal) {
    const stage = defaults?.stage ?? "new";
    return {
      name: "",
      organization_id: refId(defaults?.organization),
      main_contact_id: refId(defaults?.main_contact),
      stage,
      value: centsToDollars(undefined),
      probability: String(probabilityOf(stage)),
      close_date: "",
    };
  }
  return {
    name: deal.name,
    organization_id: refId(deal.organization ?? defaults?.organization),
    main_contact_id: refId(deal.main_contact ?? defaults?.main_contact),
    stage: deal.stage,
    value: centsToDollars(deal.value_cents),
    probability: String(deal.probability ?? probabilityOf(deal.stage)),
    close_date: deal.close_date ?? "",
  };
}

/**
 * The contact a new deal was started from, when that contact has no organization (their
 * page's "Add deal"): choosing an organization keeps them as the main contact.
 */
function startingContactOf(deal: DealFormRecord | undefined, defaults: Defaults | undefined): string | null {
  if (deal || !defaults?.main_contact || defaults.organization) return null;
  return String(defaults.main_contact.id);
}

/**
 * A deal that is already Won or Lost keeps a close date: the board and the dashboard go
 * by it. A deal moving there now gets today's date from the server if left blank.
 */
function closeDateMissing(deal: DealFormRecord | undefined, values: Values): boolean {
  if (!deal || values.stage !== deal.stage) return false;
  return isClosed(values.stage as StageKey) && values.close_date.trim() === "";
}

function payloadOf(values: Values, locked: boolean) {
  return {
    name: values.name.trim(),
    organization_id: Number(values.organization_id),
    main_contact_id: values.main_contact_id ? Number(values.main_contact_id) : null,
    stage: values.stage as StageKey,
    value_cents: dollarsToCents(values.value) ?? 0,
    probability: locked || values.probability === "" ? null : Number(values.probability),
    close_date: blankToNull(values.close_date),
  };
}

/** The list, with `extra` first if it isn't in it (a record's own organization or contact). */
const withExtra = (list: Ref[], extra: Ref | null | undefined) =>
  extra && !list.some((o) => o.id === extra.id) ? [extra, ...list] : list;

/** The organizations and contacts to choose from, keeping the deal's own (or the defaults'). */
function choicesFor(
  deal: DealFormRecord | undefined,
  defaults: Defaults | undefined,
  organizations: Ref[] | undefined,
  contacts: Ref[] | undefined,
) {
  return {
    organizations: withExtra(organizations ?? [], deal?.organization ?? defaults?.organization),
    contacts: withExtra(
      (contacts ?? []).map((c) => ({ id: c.id, name: c.name })),
      deal?.main_contact ?? defaults?.main_contact,
    ),
  };
}

function closedHint(stage: StageKey, probabilityOf: ProbabilityOf): string | undefined {
  if (!isClosed(stage)) return undefined;
  return `${stage === "won" ? "Won" : "Lost"} deals are always ${probabilityOf(stage)}%.`;
}

export function DealForm({
  open,
  onOpenChange,
  deal,
  defaults,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  deal?: DealFormRecord;
  /** For a new deal: the column's stage (R30), or the organization or contact it starts from. */
  defaults?: Defaults;
  onSaved?: (saved: Deal) => void;
}) {
  const save = useSaveDeal(deal?.id);
  const stages = useStages();
  const organizations = useOrganizationOptions();
  const { register, handleSubmit, reset, setError, setValue, getValues, control, formState } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: "",
      organization_id: "",
      main_contact_id: "",
      stage: "new",
      value: "",
      probability: "",
      close_date: "",
    },
  });

  const ready = stages.isSuccess && organizations.isSuccess;
  const probabilityOf = (stage: StageKey) => stages.data?.find((s) => s.key === stage)?.probability ?? 0;

  // Opening the form, or a new deal or defaults while open, fills it in again. The stage
  // probabilities are read as they are then, without filling in the form again when they load.
  const fill = useEffectEvent((deal: DealFormRecord | undefined, defaults: Defaults | undefined) =>
    reset(startValues(deal, defaults, probabilityOf)),
  );
  useEffect(() => {
    if (open && ready) fill(deal, defaults);
  }, [open, ready, deal, defaults]);

  const stage = useWatch({ control, name: "stage" }) as StageKey;
  const organizationId = useWatch({ control, name: "organization_id" });
  const contacts = useOrganizationContacts(organizationId ? Number(organizationId) : null);
  const locked = isClosed(stage);

  // A new stage fills in its default probability, which stays editable on open stages (Risk 2).
  // Going back to the deal's own stage gives back its own probability, set by hand or not (R23).
  const stageField = register("stage", {
    onChange: (event) => {
      const next = event.target.value as StageKey;
      const probability = deal && next === deal.stage ? deal.probability : probabilityOf(next);
      setValue("probability", String(probability), { shouldValidate: true });
    },
  });
  // The main contact belongs to the organization, so a new organization clears it.
  // Except for a new deal started from a contact with no organization (their page's
  // "Add deal"): the user has to choose an organization, and the deal is still theirs.
  const startingContact = startingContactOf(deal, defaults);
  const organizationField = register("organization_id", {
    onChange: () => {
      if (startingContact === null || getValues("main_contact_id") !== startingContact) setValue("main_contact_id", "");
    },
  });

  const onSubmit = handleSubmit(async (values) => {
    if (closeDateMissing(deal, values)) {
      setError("close_date", { type: "required", message: "Enter the date it closed" }, { shouldFocus: true });
      return;
    }
    try {
      const saved = await save.mutateAsync(payloadOf(values, locked));
      toast.success(deal ? `Saved ${saved.name}` : `Added ${saved.name}`);
      onOpenChange(false);
      onSaved?.(saved);
    } catch (error) {
      showServerErrors(error, setError, FIELDS, { value_cents: "value" });
    }
  });

  const errors = formState.errors;
  const errorOf = (name: keyof Values) => errors[name]?.message;
  const choices = choicesFor(deal, defaults, organizations.data, contacts.data);
  const missingOrganization = deal !== undefined && deal.organization === null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange} title={deal ? `Edit ${deal.name}` : "Add deal"}>
      {!ready ? (
        <p className="loading">Loading…</p>
      ) : (
        <form className="form" onSubmit={onSubmit} noValidate>
          <FormError message={formError(errors)} />
          {missingOrganization ? (
            <p className="formerror" role="status">
              This deal has no organization. Choose one to save it.
            </p>
          ) : null}
          <Field label="Name" error={errorOf("name")}>
            <input autoComplete="off" {...register("name")} />
          </Field>
          <div className="row2">
            <Field label="Organization" error={errorOf("organization_id")}>
              <select {...organizationField}>
                <option value="">{missingOrganization ? "No organization" : "Choose an organization"}</option>
                {choices.organizations.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field
              label="Main contact"
              error={errorOf("main_contact_id")}
              hint={organizationId ? undefined : "Choose an organization to see its contacts."}
            >
              <select {...register("main_contact_id")}>
                <option value="">No main contact</option>
                {choices.contacts.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </Field>
          </div>
          <div className="row2">
            <Field label="Stage" error={errorOf("stage")}>
              <select {...stageField}>
                {STAGE_ORDER.map((key) => (
                  <option key={key} value={key}>
                    {stages.data?.find((s) => s.key === key)?.name ?? key}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Value (US dollars)" error={errorOf("value")}>
              <input
                inputMode="decimal"
                autoComplete="off"
                placeholder="25000"
                className="mono"
                {...register("value")}
              />
            </Field>
          </div>
          <div className="row2">
            <Field label="Probability (%)" error={errorOf("probability")} hint={closedHint(stage, probabilityOf)}>
              <input
                inputMode="numeric"
                autoComplete="off"
                className="mono"
                readOnly={locked}
                aria-readonly={locked}
                {...register("probability")}
              />
            </Field>
            <Field label={locked ? "Close date" : "Expected close date"} error={errorOf("close_date")}>
              <input type="date" {...register("close_date")} />
            </Field>
          </div>
          <div className="buttons">
            <button type="button" className="btn secondary" onClick={() => onOpenChange(false)}>
              Cancel
            </button>
            <button type="submit" className="btn" disabled={save.isPending}>
              {deal ? "Save" : "Add deal"}
            </button>
          </div>
        </form>
      )}
    </Dialog>
  );
}
