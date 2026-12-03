import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { Dialog } from "../Dialog";
import { Field } from "./Field";
import { applyServerErrors, blankToNull } from "./serverErrors";
import { useSaveOrganization } from "../../api/hooks";
import type { Organization } from "../../api/types";

const schema = z.object({
  name: z.string().trim().min(1, "Enter a name").max(200, "Use at most 200 characters"),
  website: z.string().trim().max(300, "Use at most 300 characters"),
  industry: z.string().trim().max(300, "Use at most 300 characters"),
  notes: z.string().max(5000, "Use at most 5,000 characters"),
});
type Values = z.infer<typeof schema>;
const FIELDS = ["name", "website", "industry", "notes"];

export function OrganizationForm({
  open,
  onOpenChange,
  organization,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  organization?: Pick<Organization, "id" | "name" | "website" | "industry" | "notes">;
  onSaved?: (saved: Organization) => void;
}) {
  const save = useSaveOrganization(organization?.id);
  const [formError, setFormError] = useState<string | null>(null);
  const { register, handleSubmit, reset, setError, formState } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { name: "", website: "", industry: "", notes: "" },
  });

  useEffect(() => {
    if (!open) return;
    setFormError(null);
    reset({
      name: organization?.name ?? "",
      website: organization?.website ?? "",
      industry: organization?.industry ?? "",
      notes: organization?.notes ?? "",
    });
  }, [open, organization, reset]);

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);
    try {
      const saved = await save.mutateAsync({
        name: values.name.trim(),
        website: blankToNull(values.website),
        industry: blankToNull(values.industry),
        notes: blankToNull(values.notes),
      });
      toast.success(organization ? `Saved ${saved.name}` : `Added ${saved.name}`);
      onOpenChange(false);
      onSaved?.(saved);
    } catch (error) {
      setFormError(applyServerErrors(error, setError, FIELDS));
    }
  });

  const errors = formState.errors;
  return (
    <Dialog open={open} onOpenChange={onOpenChange} title={organization ? `Edit ${organization.name}` : "Add organization"}>
      <form className="form" onSubmit={onSubmit} noValidate>
        {formError ? (
          <p className="formerror" role="alert">
            {formError}
          </p>
        ) : null}
        <Field label="Name" error={errors.name?.message}>
          <input autoComplete="off" {...register("name")} />
        </Field>
        <div className="row2">
          <Field label="Website" error={errors.website?.message}>
            <input autoComplete="off" placeholder="example.com" {...register("website")} />
          </Field>
          <Field label="Industry" error={errors.industry?.message}>
            <input autoComplete="off" placeholder="Retail" {...register("industry")} />
          </Field>
        </div>
        <Field label="Notes" error={errors.notes?.message}>
          <textarea {...register("notes")} />
        </Field>
        <div className="buttons">
          <button type="button" className="btn secondary" onClick={() => onOpenChange(false)}>
            Cancel
          </button>
          <button type="submit" className="btn" disabled={save.isPending}>
            {organization ? "Save" : "Add organization"}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
