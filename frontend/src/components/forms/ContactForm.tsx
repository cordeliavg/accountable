import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { Dialog } from "../Dialog";
import { Field, FormError } from "./Field";
import { EMAIL_PATTERN, formError, showServerErrors, blankToNull } from "./serverErrors";
import { useOrganizationOptions, useSaveContact } from "../../api/hooks";
import type { Contact, StatusKey } from "../../api/types";
import { STATUS_NAMES } from "../../lib/stages";

const schema = z.object({
  name: z.string().trim().min(1, "Enter a name").max(200, "Use at most 200 characters"),
  email: z
    .string()
    .trim()
    .refine((v) => v === "" || EMAIL_PATTERN.test(v), "Enter a valid email address, such as name@example.com"),
  phone: z.string().trim().max(60, "Use at most 60 characters"),
  job_title: z.string().trim().max(300, "Use at most 300 characters"),
  organization_id: z.string(),
  status: z.enum(["lead", "qualified", "customer"]),
});
type Values = z.infer<typeof schema>;
const FIELDS = ["name", "email", "phone", "job_title", "organization_id", "status"];

export type ContactFormRecord = Pick<
  Contact,
  "id" | "name" | "email" | "phone" | "job_title" | "status" | "organization"
>;

function startValues(contact: ContactFormRecord | undefined, organizationId: number | undefined): Values {
  return {
    name: contact?.name ?? "",
    email: contact?.email ?? "",
    phone: contact?.phone ?? "",
    job_title: contact?.job_title ?? "",
    organization_id: String(contact?.organization?.id ?? organizationId ?? ""),
    status: contact?.status ?? "lead",
  };
}

export function ContactForm({
  open,
  onOpenChange,
  contact,
  organizationId,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  contact?: ContactFormRecord;
  /** For "Add contact" on an organization's page. */
  organizationId?: number;
  onSaved?: (saved: Contact) => void;
}) {
  const save = useSaveContact(contact?.id);
  const organizations = useOrganizationOptions();
  const { register, handleSubmit, reset, setError, formState } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { name: "", email: "", phone: "", job_title: "", organization_id: "", status: "lead" },
  });

  const optionsReady = organizations.isSuccess;
  useEffect(() => {
    if (!open || !optionsReady) return;
    reset(startValues(contact, organizationId));
  }, [open, optionsReady, contact, organizationId, reset]);

  const onSubmit = handleSubmit(async (values) => {
    try {
      const saved = await save.mutateAsync({
        name: values.name.trim(),
        email: blankToNull(values.email),
        phone: blankToNull(values.phone),
        job_title: blankToNull(values.job_title),
        organization_id: values.organization_id ? Number(values.organization_id) : null,
        status: values.status as StatusKey,
      });
      toast.success(contact ? `Saved ${saved.name}` : `Added ${saved.name}`);
      onOpenChange(false);
      onSaved?.(saved);
    } catch (error) {
      showServerErrors(error, setError, FIELDS);
    }
  });

  const errors = formState.errors;
  const options = organizations.data ?? [];
  const current = contact?.organization;
  return (
    <Dialog open={open} onOpenChange={onOpenChange} title={contact ? `Edit ${contact.name}` : "Add contact"}>
      {!organizations.isSuccess ? (
        <p className="loading">Loading…</p>
      ) : (
        <form className="form" onSubmit={onSubmit} noValidate>
          <FormError message={formError(errors)} />
          <Field label="Name" error={errors.name?.message}>
            <input autoComplete="off" {...register("name")} />
          </Field>
          <div className="row2">
            <Field label="Email" error={errors.email?.message}>
              <input type="email" autoComplete="off" placeholder="name@example.com" {...register("email")} />
            </Field>
            <Field label="Phone" error={errors.phone?.message}>
              <input type="tel" autoComplete="off" {...register("phone")} />
            </Field>
          </div>
          <Field label="Job title" error={errors.job_title?.message}>
            <input autoComplete="off" {...register("job_title")} />
          </Field>
          <div className="row2">
            <Field label="Organization" error={errors.organization_id?.message}>
              <select {...register("organization_id")}>
                <option value="">No organization</option>
                {current && !options.some((o) => o.id === current.id) ? (
                  <option value={current.id}>{current.name}</option>
                ) : null}
                {options.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Status" error={errors.status?.message}>
              <select {...register("status")}>
                {(Object.keys(STATUS_NAMES) as StatusKey[]).map((s) => (
                  <option key={s} value={s}>
                    {STATUS_NAMES[s]}
                  </option>
                ))}
              </select>
            </Field>
          </div>
          <div className="buttons">
            <button type="button" className="btn secondary" onClick={() => onOpenChange(false)}>
              Cancel
            </button>
            <button type="submit" className="btn" disabled={save.isPending}>
              {contact ? "Save" : "Add contact"}
            </button>
          </div>
        </form>
      )}
    </Dialog>
  );
}
