/**
 * The delete dialog (R33-R35). With no linked records it offers Delete and Cancel.
 * With links, it lists them by kind and offers Delete everything, Delete only this
 * record, and Choose which to delete. The backend works out what each choice does.
 */
import { useEffect, useMemo, useState } from "react";
import { RadioGroup } from "radix-ui";
import { toast } from "sonner";
import { Dialog } from "./Dialog";
import { useDeleteRecord, useDeletePreview, useLinks } from "../api/hooks";
import { errorMessage } from "../api/client";
import type { DeleteChoice, DeleteEffects, DeleteMode, DeleteResult, Links, RecordKind } from "../api/types";

const KIND_WORD: Record<RecordKind, string> = { organizations: "organization", contacts: "contact", deals: "deal" };
const GROUPS: { key: keyof Links["groups"]; label: string }[] = [
  { key: "contacts", label: "Contacts" },
  { key: "deals", label: "Deals" },
  { key: "activities", label: "Notes, calls and emails" },
];

export function deletedMessage(result: Pick<DeleteResult, "name" | "linked_records">): string {
  const n = result.linked_records;
  if (n === 0) return `Deleted ${result.name}`;
  return `Deleted ${result.name} and ${n} linked record${n === 1 ? "" : "s"}`;
}

function confirmLabel(effects: DeleteEffects | undefined): string {
  const total = 1 + (effects?.linked_records ?? 0);
  return `Delete ${total} record${total === 1 ? "" : "s"}`;
}

function Notes({ kind, effects }: { kind: RecordKind; effects: DeleteEffects | undefined }) {
  if (!effects) return null;
  const notes: string[] = [];
  if (effects.activities_without_link > 0) {
    const n = effects.activities_without_link;
    notes.push(
      `${n === 1 ? "1 activity" : `${n} activities`} will be deleted because ${n === 1 ? "it belongs" : "they belong"} only to ${
        kind === "organizations" ? "records being deleted" : `this ${KIND_WORD[kind]}`
      }.`,
    );
  }
  for (const deal of effects.deals_losing_contact) {
    notes.push(`${deal.name} will lose its main contact.`);
  }
  if (notes.length === 0) return null;
  return (
    <ul className="notes" aria-label="What else happens">
      {notes.map((n) => (
        <li key={n}>{n}</li>
      ))}
    </ul>
  );
}

export function DeleteDialog({
  kind,
  id,
  name,
  open,
  onOpenChange,
  onDeleted,
}: {
  kind: RecordKind;
  id: number;
  name: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDeleted?: (result: DeleteResult) => void;
}) {
  const links = useLinks(kind, id, open);
  const remove = useDeleteRecord(kind, id);
  const [mode, setMode] = useState<DeleteMode | "">("");
  const [ticked, setTicked] = useState<Record<string, number[]>>({});

  useEffect(() => {
    if (open) {
      setMode("");
      setTicked({});
    }
  }, [open]);

  const choice: DeleteChoice = useMemo(
    () => (mode === "some" ? { mode, delete_ids: ticked } : { mode: mode || "only" }),
    [mode, ticked],
  );
  const preview = useDeletePreview(kind, id, choice, open && mode === "some");
  const data = links.data;
  const effects = mode === "all" ? data?.effects.all : mode === "only" ? data?.effects.only : mode === "some" ? preview.data : undefined;

  const toggle = (group: string, itemId: number) =>
    setTicked((old) => {
      const list = old[group] ?? [];
      return { ...old, [group]: list.includes(itemId) ? list.filter((x) => x !== itemId) : [...list, itemId] };
    });

  const confirm = async () => {
    try {
      const result = await remove.mutateAsync(data?.has_links ? choice : { mode: "all" });
      toast.success(deletedMessage(result));
      onOpenChange(false);
      onDeleted?.(result);
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={`Delete ${name}?`}
      wide={data?.has_links}
      description={
        data && !data.has_links
          ? `This deletes the ${KIND_WORD[kind]} ${name}. It can't be undone.`
          : data
            ? `${name} has linked records. Choose what happens to them. This can't be undone.`
            : undefined
      }
    >
      {links.isPending ? (
        <p className="loading">Loading what's linked…</p>
      ) : links.isError ? (
        <p className="formerror" role="alert">
          {errorMessage(links.error)}
        </p>
      ) : data && data.has_links ? (
        <>
          <div className="linkgroups">
            {GROUPS.filter((g) => data.groups[g.key].length > 0).map((g) => (
              <div key={g.key}>
                <h3>
                  {g.label} ({data.groups[g.key].length})
                </h3>
                <ul>
                  {data.groups[g.key].map((item) => (
                    <li key={item.id}>{item.name}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
          <RadioGroup.Root
            className="options"
            aria-label="What to delete"
            value={mode}
            onValueChange={(value) => setMode(value as DeleteMode)}
          >
            <RadioGroup.Item value="all" className="option">
              <span className="radio" aria-hidden="true">
                <RadioGroup.Indicator asChild>
                  <span />
                </RadioGroup.Indicator>
              </span>
              <span>
                <b>Delete everything</b>
                <small>Delete {name} and every linked record listed above.</small>
              </span>
            </RadioGroup.Item>
            <RadioGroup.Item value="only" className="option">
              <span className="radio" aria-hidden="true">
                <RadioGroup.Indicator asChild>
                  <span />
                </RadioGroup.Indicator>
              </span>
              <span>
                <b>Delete only this record</b>
                <small>Keep the linked records, no longer linked to {name}.</small>
              </span>
            </RadioGroup.Item>
            <RadioGroup.Item value="some" className="option">
              <span className="radio" aria-hidden="true">
                <RadioGroup.Indicator asChild>
                  <span />
                </RadioGroup.Indicator>
              </span>
              <span>
                <b>Choose which to delete</b>
                <small>Tick the linked records to delete. The rest are kept.</small>
              </span>
            </RadioGroup.Item>
          </RadioGroup.Root>
          {mode === "some" ? (
            <fieldset className="checklist" style={{ border: 0, padding: 0 }}>
              <legend className="sr-only">Linked records to delete</legend>
              {GROUPS.filter((g) => data.groups[g.key].length > 0).map((g) => (
                <div key={g.key}>
                  <h4>{g.label}</h4>
                  {data.groups[g.key].map((item) => (
                    <label key={item.id} className="checkrow">
                      <input
                        type="checkbox"
                        checked={(ticked[g.key] ?? []).includes(item.id)}
                        onChange={() => toggle(g.key, item.id)}
                      />
                      {item.name}
                    </label>
                  ))}
                </div>
              ))}
            </fieldset>
          ) : null}
          <Notes kind={kind} effects={effects} />
          <div className="buttons">
            <button type="button" className="btn secondary" onClick={() => onOpenChange(false)}>
              Cancel
            </button>
            <button type="button" className="btn danger" onClick={confirm} disabled={!mode || remove.isPending}>
              {mode ? confirmLabel(effects) : "Choose an option"}
            </button>
          </div>
        </>
      ) : (
        <div className="buttons">
          <button type="button" className="btn secondary" onClick={() => onOpenChange(false)}>
            Cancel
          </button>
          <button type="button" className="btn danger" onClick={confirm} disabled={remove.isPending}>
            Delete
          </button>
        </div>
      )}
    </Dialog>
  );
}
