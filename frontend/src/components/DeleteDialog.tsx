/**
 * The delete dialog (R33-R35). With no linked records it offers Delete and Cancel.
 * With links, it lists them by kind and offers Delete everything, Delete only this
 * record, and Choose which to delete. The backend works out what each choice does.
 *
 * No delete removes a deal that quotes hold (R97): a held deal's dialog says why and offers
 * only Close, and on an organization or a contact, Delete everything is off while it would
 * delete one, with the reason, and those deals can't be ticked. A delete the backend refuses
 * anyway, such as one sent while a teammate added a quote, shows its words in the dialog.
 */
import { useMemo, useRef, useState, type ReactNode } from "react";
import { RadioGroup } from "radix-ui";
import { toast } from "sonner";
import { Dialog } from "./Dialog";
import { useDeleteRecord, useDeletePreview, useLinks } from "../api/hooks";
import { ApiError, errorMessage } from "../api/client";
import type { DeleteChoice, DeleteEffects, DeleteMode, DeleteResult, Holding, Links, RecordKind } from "../api/types";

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

function chosenEffects(
  mode: DeleteMode | "",
  data: Links | undefined,
  preview: DeleteEffects | undefined,
): DeleteEffects | undefined {
  if (mode === "all") return data?.effects.all;
  if (mode === "only") return data?.effects.only;
  return mode === "some" ? preview : undefined;
}

function dialogDescription(kind: RecordKind, name: string, data: Links | undefined): string | undefined {
  if (!data) return undefined;
  return data.has_links
    ? `${name} has linked records. Choose what happens to them. This can't be undone.`
    : `This deletes the ${KIND_WORD[kind]} ${name}. It can't be undone.`;
}

const OPTIONS: { value: DeleteMode; title: string; text: (name: string) => string }[] = [
  { value: "all", title: "Delete everything", text: (name) => `Delete ${name} and every linked record listed above.` },
  {
    value: "only",
    title: "Delete only this record",
    text: (name) => `Keep the linked records, no longer linked to ${name}.`,
  },
  {
    value: "some",
    title: "Choose which to delete",
    text: () => "Tick the linked records to delete. The rest are kept.",
  },
];

/** "1 quote", "2 quotes", as the backend says them (holds.py). */
function held(holding: Holding[]): string {
  return holding.map(({ noun, count }) => `${count} ${noun}${count === 1 ? "" : "s"}`).join(" and ");
}

/** The three choices for a record with links (R35). A refused one is off, with its reason (R97). */
function ModeOptions({
  name,
  mode,
  refused,
  onChange,
}: {
  name: string;
  mode: DeleteMode | "";
  refused: Partial<Record<DeleteMode, string | null>>;
  onChange: (mode: DeleteMode) => void;
}) {
  return (
    <RadioGroup.Root
      className="options"
      aria-label="What to delete"
      value={mode}
      onValueChange={(value) => onChange(value as DeleteMode)}
    >
      {OPTIONS.map((option) => {
        const reason = refused[option.value];
        return (
          <RadioGroup.Item key={option.value} value={option.value} className="option" disabled={Boolean(reason)}>
            <span className="radio" aria-hidden="true">
              <RadioGroup.Indicator asChild>
                <span />
              </RadioGroup.Indicator>
            </span>
            <span>
              <b>{option.title}</b>
              <small>{reason ?? option.text(name)}</small>
            </span>
          </RadioGroup.Item>
        );
      })}
    </RadioGroup.Root>
  );
}

/** The linked records, by kind, with a box to tick for each ("Choose which to delete"). */
function Checklist({
  data,
  ticked,
  onToggle,
}: {
  data: Links;
  ticked: Record<string, number[]>;
  onToggle: (group: string, itemId: number) => void;
}) {
  return (
    <fieldset className="checklist" style={{ border: 0, padding: 0 }}>
      <legend className="sr-only">Linked records to delete</legend>
      {GROUPS.filter((g) => data.groups[g.key].length > 0).map((g) => (
        <div key={g.key}>
          <h4>{g.label}</h4>
          {data.groups[g.key].map((item) => {
            const holding = "held_by" in item ? item.held_by : [];
            return (
              <label key={item.id} className="checkrow">
                <input
                  type="checkbox"
                  checked={(ticked[g.key] ?? []).includes(item.id)}
                  disabled={holding.length > 0}
                  onChange={() => onToggle(g.key, item.id)}
                />
                {item.name}
                {holding.length > 0 ? (
                  <small className="checkreason">has {held(holding)}, so it can't be deleted</small>
                ) : null}
              </label>
            );
          })}
        </div>
      ))}
    </fieldset>
  );
}

/** The linked records, by kind, as the dialog lists them before the choices. */
function LinkGroups({ data }: { data: Links }) {
  return (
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
  );
}

/** Delete with the number of records it deletes, once a choice is made, and off while it can't go ahead. */
function ConfirmButton({
  mode,
  effects,
  disabled,
  onClick,
}: {
  mode: DeleteMode | "";
  effects: DeleteEffects | undefined;
  disabled: boolean;
  onClick: () => void;
}) {
  return (
    <button type="button" className="btn danger" onClick={onClick} disabled={!mode || disabled}>
      {mode ? confirmLabel(effects) : "Choose an option"}
    </button>
  );
}

type DialogProps = {
  kind: RecordKind;
  id: number;
  name: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDeleted?: (result: DeleteResult) => void;
};

/** The deal's own links when quotes hold it: then it can't be deleted at all, whatever the choice (R97). */
/**
 * The record itself is held, so no choice can delete it: a deal with quotes or invoices, or an
 * organization an issued invoice was billed to (R97, R113). The backend says what holds it.
 */
function heldRecord(data: Links | undefined): Links | null {
  return data && data.held_by.length > 0 ? data : null;
}

function heldWords(data: Links): string {
  return data.effects.all.refused ?? `This deal has ${held(data.held_by)}, so it can't be deleted.`;
}

export function DeleteDialog({ kind, id, name, open, onOpenChange, onDeleted }: DialogProps) {
  const links = useLinks(kind, id, open);
  const remove = useDeleteRecord(kind, id);
  const [mode, setMode] = useState<DeleteMode | "">("");
  const [ticked, setTicked] = useState<Record<string, number[]>>({});
  // The backend's words for a delete it refused, such as a deal a teammate has just quoted (R97).
  const [refusal, setRefusal] = useState<string | null>(null);

  // Each time the dialog opens, it starts with no choice made.
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setMode("");
      setTicked({});
      setRefusal(null);
    }
  }

  const choice: DeleteChoice = useMemo(
    () => (mode === "some" ? { mode, delete_ids: ticked } : { mode: mode || "only" }),
    [mode, ticked],
  );
  const preview = useDeletePreview(kind, id, choice, open && mode === "some");
  const data = links.data;
  const effects = chosenEffects(mode, data, preview.data);

  const toggle = (group: string, itemId: number) =>
    setTicked((old) => {
      const list = old[group] ?? [];
      return { ...old, [group]: list.includes(itemId) ? list.filter((x) => x !== itemId) : [...list, itemId] };
    });

  const refused = (message: string) => {
    // Something now holds a deal this would delete: say so here, and read the links again.
    setRefusal(message);
    setMode("");
    setTicked({});
    void links.refetch();
  };

  // A second quick press can land before the button redraws as disabled.
  const deleting = useRef(false);
  const confirm = async () => {
    if (deleting.current) return;
    deleting.current = true;
    try {
      const result = await remove.mutateAsync(data?.has_links ? choice : { mode: "all" });
      toast.success(deletedMessage(result));
      onOpenChange(false);
      onDeleted?.(result);
    } catch (error) {
      if (error instanceof ApiError && error.status === 409) refused(error.message);
      else toast.error(errorMessage(error));
    } finally {
      deleting.current = false;
    }
  };

  const cancel = (
    <button type="button" className="btn secondary" onClick={() => onOpenChange(false)}>
      Cancel
    </button>
  );
  let body: ReactNode;
  if (links.isPending) body = <p className="loading">Loading what's linked…</p>;
  else if (links.isError) {
    body = (
      <p className="formerror" role="alert">
        {errorMessage(links.error)}
      </p>
    );
  } else if (data?.has_links) {
    body = (
      <>
        <LinkGroups data={data} />
        <ModeOptions
          name={name}
          mode={mode}
          refused={{ all: data.effects.all.refused, only: data.effects.only.refused }}
          onChange={(chosen) => {
            setMode(chosen);
            setRefusal(null);
          }}
        />
        {mode === "some" ? <Checklist data={data} ticked={ticked} onToggle={toggle} /> : null}
        <Notes kind={kind} effects={effects} />
        <div className="buttons">
          {cancel}
          <ConfirmButton
            mode={mode}
            effects={effects}
            disabled={remove.isPending || Boolean(refusal ?? effects?.refused)}
            onClick={confirm}
          />
        </div>
      </>
    );
  } else {
    body = (
      <div className="buttons">
        {cancel}
        <button type="button" className="btn danger" onClick={confirm} disabled={remove.isPending}>
          Delete
        </button>
      </div>
    );
  }

  // The same Dialog whichever it shows, so it keeps the button that opened it when the links
  // arrive and turn it into the held deal's: a new Dialog would take focus back to nothing.
  const heldBy = heldRecord(data);
  if (heldBy) {
    return (
      <Dialog
        open={open}
        onOpenChange={onOpenChange}
        title={`${name} can't be deleted`}
        description={heldWords(heldBy)}
      >
        <div className="buttons">
          <button type="button" className="btn secondary" onClick={() => onOpenChange(false)}>
            Close
          </button>
        </div>
      </Dialog>
    );
  }

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={`Delete ${name}?`}
      wide={data?.has_links}
      description={dialogDescription(kind, name, data)}
    >
      {refusal ? (
        <p className="formerror" role="alert">
          {refusal}
        </p>
      ) : null}
      {body}
    </Dialog>
  );
}
