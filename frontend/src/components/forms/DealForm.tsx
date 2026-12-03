import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { Dialog } from "../Dialog";
import { Field } from "./Field";
import { applyServerErrors, blankToNull } from "./serverErrors";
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
  defaults?: { stage?: StageKey; organization?: Ref; main_contact?: Ref };
  onSaved?: (saved: Deal) => void;
}) {
  const save = useSaveDeal(deal?.id);
  const stages = useStages();
  const organizations = useOrganizationOptions();
  const [formError, setFormError] = useState<string | null>(null);
  const { register, handleSubmit, reset, setError, setValue, getValues, watch, formState } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { name: "", organization_id: "", main_contact_id: "", stage: "new", value: "", probability: "", close_date: "" },
  });

  const ready = stages.isSuccess && organizations.isSuccess;
  const probabilityOf = (stage: StageKey) => stages.data?.find((s) => s.key === stage)?.probability ?? 0;

  useEffect(() => {
    if (!open || !ready) return;
    setFormError(null);
    const stage = deal?.stage ?? defaults?.stage ?? "new";
    reset({
      name: deal?.name ?? "",
      organization_id: String(deal?.organization?.id ?? defaults?.organization?.id ?? ""),
      main_contact_id: String(deal?.main_contact?.id ?? defaults?.main_contact?.id ?? ""),
      stage,
      value: centsToDollars(deal?.value_cents),
      probability: String(deal?.probability ?? probabilityOf(stage)),
      close_date: deal?.close_date ?? "",
    });
    // probabilityOf reads the loaded stages, which `ready` covers.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, ready, deal, defaults, reset]);

  const stage = watch("stage") as StageKey;
  const organizationId = watch("organization_id");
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
  const startingContact = !deal && defaults?.main_contact && !defaults.organization ? String(defaults.main_contact.id) : null;
  const organizationField = register("organization_id", {
    onChange: () => {
      if (startingContact === null || getValues("main_contact_id") !== startingContact) setValue("main_contact_id", "");
    },
  });

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);
    // A deal that is already Won or Lost keeps a close date: the board and the dashboard
    // go by it. A deal moving there now gets today's date from the server if left blank.
    if (deal && isClosed(values.stage as StageKey) && values.stage === deal.stage && values.close_date.trim() === "") {
      setError("close_date", { type: "required", message: "Enter the date it closed" }, { shouldFocus: true });
      return;
    }
    try {
      const saved = await save.mutateAsync({
        name: values.name.trim(),
        organization_id: Number(values.organization_id),
        main_contact_id: values.main_contact_id ? Number(values.main_contact_id) : null,
        stage: values.stage as StageKey,
        value_cents: dollarsToCents(values.value) ?? 0,
        probability: locked || values.probability === "" ? null : Number(values.probability),
        close_date: blankToNull(values.close_date),
      });
      toast.success(deal ? `Saved ${saved.name}` : `Added ${saved.name}`);
      onOpenChange(false);
      onSaved?.(saved);
    } catch (error) {
      setFormError(applyServerErrors(error, setError, FIELDS, { value_cents: "value" }));
    }
  });

  const errors = formState.errors;
  const orgOptions = organizations.data ?? [];
  const keep = (list: Ref[], extra: Ref | null | undefined) =>
    extra && !list.some((o) => o.id === extra.id) ? [extra, ...list] : list;
  const contactOptions: Ref[] = keep(
    (contacts.data ?? []).map((c) => ({ id: c.id, name: c.name })),
    deal?.main_contact ?? defaults?.main_contact,
  );
  const missingOrganization = deal !== undefined && deal.organization === null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange} title={deal ? `Edit ${deal.name}` : "Add deal"}>
      {!ready ? (
        <p className="loading">Loading…</p>
      ) : (
        <form className="form" onSubmit={onSubmit} noValidate>
          {formError ? (
            <p className="formerror" role="alert">
              {formError}
            </p>
          ) : null}
          {missingOrganization ? (
            <p className="formerror" role="status">
              This deal has no organization. Choose one to save it.
            </p>
          ) : null}
          <Field label="Name" error={errors.name?.message}>
            <input autoComplete="off" {...register("name")} />
          </Field>
          <div className="row2">
            <Field label="Organization" error={errors.organization_id?.message}>
              <select {...organizationField}>
                <option value="">{missingOrganization ? "No organization" : "Choose an organization"}</option>
                {keep(orgOptions, deal?.organization ?? defaults?.organization).map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Main contact" error={errors.main_contact_id?.message} hint={organizationId ? undefined : "Choose an organization to see its contacts."}>
              <select {...register("main_contact_id")}>
                <option value="">No main contact</option>
                {contactOptions.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </Field>
          </div>
          <div className="row2">
            <Field label="Stage" error={errors.stage?.message}>
              <select {...stageField}>
                {STAGE_ORDER.map((key) => (
                  <option key={key} value={key}>
                    {stages.data?.find((s) => s.key === key)?.name ?? key}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Value (US dollars)" error={errors.value?.message}>
              <input inputMode="decimal" autoComplete="off" placeholder="25000" className="mono" {...register("value")} />
            </Field>
          </div>
          <div className="row2">
            <Field
              label="Probability (%)"
              error={errors.probability?.message}
              hint={locked ? `${stage === "won" ? "Won" : "Lost"} deals are always ${probabilityOf(stage)}%.` : undefined}
            >
              <input inputMode="numeric" autoComplete="off" className="mono" readOnly={locked} aria-readonly={locked} {...register("probability")} />
            </Field>
            <Field label={locked ? "Close date" : "Expected close date"} error={errors.close_date?.message}>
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
