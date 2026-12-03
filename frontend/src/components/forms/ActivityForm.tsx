import { useEffect } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { Dialog } from "../Dialog";
import { Field, FormError } from "./Field";
import { formError, showServerErrors, blankToNull, toLocalInput } from "./serverErrors";
import { useSaveActivity } from "../../api/hooks";
import type { ActivityKind, Ref, TimelineEntry } from "../../api/types";

const KINDS: { key: ActivityKind; label: string }[] = [
  { key: "note", label: "Note" },
  { key: "call", label: "Call" },
  { key: "email", label: "Email" },
];

const schema = z.object({
  kind: z.enum(["note", "call", "email"], { message: "Choose note, call or email" }),
  description: z.string().trim().min(1, "Enter a description").max(5000, "Use at most 5,000 characters"),
  occurred_at: z.string().min(1, "Enter a date and time"),
  follow_up_date: z.string(),
  follow_up_done: z.boolean(),
  also_on_contact: z.boolean(),
});
type Values = z.infer<typeof schema>;
const FIELDS = ["kind", "description", "occurred_at", "follow_up_date", "follow_up_done"];

function startValues(activity: TimelineEntry | undefined): Values {
  return {
    kind: (activity?.kind as ActivityKind) ?? "note",
    description: activity?.description ?? "",
    occurred_at: toLocalInput(activity?.occurred_at ?? new Date()),
    follow_up_date: activity?.follow_up_date ?? "",
    follow_up_done: activity?.follow_up_done ?? false,
    also_on_contact: true,
  };
}

function subtitle(activity: TimelineEntry | undefined, contact: Ref | undefined, deal: Ref | undefined) {
  if (activity) return undefined;
  if (deal) return `On ${deal.name}`;
  return contact ? `With ${contact.name}` : undefined;
}

/**
 * Log or edit a note, call or email (R20, R21).
 * Logged on a deal with a main contact, it offers "Also show on the contact's timeline", ticked.
 */
export function ActivityForm({
  open,
  onOpenChange,
  activity,
  contact,
  deal,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  activity?: TimelineEntry;
  /** Logging on a contact's page. */
  contact?: Ref;
  /** Logging on a deal's page, with its main contact if it has one. */
  deal?: Ref & { main_contact: Ref | null };
}) {
  const save = useSaveActivity(activity?.id);
  const { register, handleSubmit, reset, setError, formState, control, setValue } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      kind: "note",
      description: "",
      occurred_at: "",
      follow_up_date: "",
      follow_up_done: false,
      also_on_contact: true,
    },
  });

  useEffect(() => {
    if (!open) return;
    reset(startValues(activity));
  }, [open, activity, reset]);

  const showAlsoOnContact = !activity && deal !== undefined && deal.main_contact !== null;
  const kind = useWatch({ control, name: "kind" });
  const hasFollowUp = useWatch({ control, name: "follow_up_date" }) !== "";

  const onSubmit = handleSubmit(async (values) => {
    const common = {
      kind: values.kind,
      description: values.description.trim(),
      occurred_at: new Date(values.occurred_at).toISOString(),
      follow_up_date: blankToNull(values.follow_up_date),
    };
    try {
      if (activity) {
        await save.mutateAsync({ ...common, follow_up_done: values.follow_up_done });
        toast.success("Saved");
      } else {
        await save.mutateAsync({
          ...common,
          contact_id: contact?.id ?? null,
          deal_id: deal?.id ?? null,
          also_on_contact: showAlsoOnContact ? values.also_on_contact : true,
        });
        toast.success(`Logged ${KINDS.find((k) => k.key === values.kind)?.label.toLowerCase()}`);
      }
      onOpenChange(false);
    } catch (error) {
      showServerErrors(error, setError, FIELDS);
    }
  });

  const errors = formState.errors;
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={activity ? "Edit activity" : "Log activity"}
      description={subtitle(activity, contact, deal)}
    >
      <form className="form" onSubmit={onSubmit} noValidate>
        <FormError message={formError(errors)} />
        <div className="field">
          <span className="label" id="activity-kind">
            Type
          </span>
          <div
            className="segmented"
            role="radiogroup"
            aria-labelledby="activity-kind"
            style={{ alignSelf: "flex-start" }}
          >
            {KINDS.map((k) => (
              <button
                key={k.key}
                type="button"
                role="radio"
                aria-checked={kind === k.key}
                onClick={() => setValue("kind", k.key, { shouldValidate: true })}
              >
                {k.label}
              </button>
            ))}
          </div>
          {errors.kind ? <span className="error">{errors.kind.message}</span> : null}
        </div>
        <Field label="Description" error={errors.description?.message}>
          <textarea {...register("description")} />
        </Field>
        <div className="row2">
          <Field label="When" error={errors.occurred_at?.message}>
            <input type="datetime-local" {...register("occurred_at")} />
          </Field>
          <Field
            label="Follow-up date"
            error={errors.follow_up_date?.message}
            hint="Optional. It shows on the dashboard until it's done."
          >
            <input type="date" {...register("follow_up_date")} />
          </Field>
        </div>
        {activity && hasFollowUp ? (
          <label className="checkrow">
            <input type="checkbox" {...register("follow_up_done")} />
            Follow-up done
          </label>
        ) : null}
        {showAlsoOnContact ? (
          <label className="checkrow">
            <input type="checkbox" {...register("also_on_contact")} />
            Also show on the contact's timeline ({deal?.main_contact?.name})
          </label>
        ) : null}
        <div className="buttons">
          <button type="button" className="btn secondary" onClick={() => onOpenChange(false)}>
            Cancel
          </button>
          <button type="submit" className="btn" disabled={save.isPending}>
            {activity ? "Save" : "Log activity"}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
