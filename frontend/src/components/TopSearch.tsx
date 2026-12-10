/**
 * The search box in the top bar (R52): organizations, contacts, deals and active products by
 * name, in four groups under the box. For screen readers it's a combobox with a list of options.
 */
import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { useNavigate } from "react-router";
import { useTopSearch, type SearchResults } from "../api/search";
import { price } from "../finance/lib/money";
import { STAGE_NAMES } from "../lib/stages";
import { Icon } from "./Icon";
import { StageDot } from "./StagePill";
import "./TopSearch.css";

type Option = { key: string; to: string; name: string; muted: ReactNode };
type Group = { label: string; options: Option[]; total: number };

export function groupsOf(results: SearchResults): Group[] {
  const groups: Group[] = [
    {
      label: "Organizations",
      total: results.organizations.total,
      options: results.organizations.items.map((o) => ({
        key: `o${o.id}`,
        to: `/organizations/${o.id}`,
        name: o.name,
        muted: o.industry ?? "",
      })),
    },
    {
      label: "Contacts",
      total: results.contacts.total,
      options: results.contacts.items.map((c) => ({
        key: `c${c.id}`,
        to: `/contacts/${c.id}`,
        name: c.name,
        muted: c.organization?.name ?? "",
      })),
    },
    {
      label: "Deals",
      total: results.deals.total,
      options: results.deals.items.map((d) => ({
        key: `d${d.id}`,
        to: `/deals/${d.id}`,
        name: d.name,
        muted: (
          <>
            {d.organization ? `${d.organization.name} · ` : ""}
            <StageDot stage={d.stage} /> {STAGE_NAMES[d.stage]}
          </>
        ),
      })),
    },
    {
      label: "Products",
      total: results.products.total,
      options: results.products.items.map((p) => ({
        key: `p${p.id}`,
        to: `/products/${p.id}`,
        name: p.name,
        // Its unit price with its cents, in JetBrains Mono (R69).
        muted: <span className="topsearch-price">{price(p.unit_price_cents)}</span>,
      })),
    },
  ];
  return groups.filter((g) => g.options.length > 0);
}

/** The option the arrow keys reach next: from none, the first or the last; then round in a loop. */
export function nextOption(current: number, down: boolean, count: number): number {
  if (current < 0) return down ? 0 : count - 1;
  return (current + (down ? 1 : -1) + count) % count;
}

export function TopSearch() {
  const [text, setText] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const box = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();
  const id = useId();
  const search = useTopSearch(text);

  const groups = search.data && text.trim() ? groupsOf(search.data) : [];
  const options = groups.flatMap((g) => g.options);
  const count = options.length;
  const showList = open && text.trim() !== "" && search.data !== undefined;

  useEffect(() => {
    function closeOnOutsideClick(event: MouseEvent) {
      if (box.current && !box.current.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", closeOnOutsideClick);
    return () => document.removeEventListener("mousedown", closeOnOutsideClick);
  }, []);

  function choose(option: Option) {
    navigate(option.to);
    setText("");
    setOpen(false);
    setActive(-1);
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Escape") {
      if (showList) setOpen(false);
      else setText("");
      setActive(-1);
    } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (!count) return;
      setOpen(true);
      const down = event.key === "ArrowDown";
      setActive((current) => nextOption(current, down, count));
    } else if (event.key === "Enter" && showList && options[active]) {
      event.preventDefault();
      choose(options[active]);
    }
  }

  const optionId = (index: number) => `${id}-option-${index}`;
  let index = -1;
  return (
    <div className="topsearch" ref={box}>
      <span className="topsearch-icon" aria-hidden="true">
        <Icon name="search" />
      </span>
      <input
        type="text"
        role="combobox"
        aria-label="Search organizations, contacts, deals and products"
        aria-expanded={showList}
        aria-controls={`${id}-list`}
        aria-autocomplete="list"
        aria-activedescendant={showList && active >= 0 ? optionId(active) : undefined}
        placeholder="Search"
        autoComplete="off"
        value={text}
        onChange={(event) => {
          setText(event.target.value);
          setOpen(true);
          setActive(-1);
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={onKeyDown}
      />
      <span className="sr-only" aria-live="polite">
        {showList ? `${count} ${count === 1 ? "result" : "results"}` : ""}
      </span>
      {showList ? (
        <div className="topsearch-panel" id={`${id}-list`} role="listbox" aria-label="Search results">
          {groups.length === 0 ? (
            <p className="topsearch-empty">No organizations, contacts, deals or products match “{text.trim()}”.</p>
          ) : (
            groups.map((group) => (
              <div key={group.label} role="group" aria-labelledby={`${id}-${group.label}`}>
                <div className="topsearch-heading" id={`${id}-${group.label}`}>
                  {group.label}
                  {group.total > group.options.length ? (
                    <span className="mono">
                      {group.options.length} of {group.total}
                    </span>
                  ) : null}
                </div>
                {group.options.map((option) => {
                  index += 1;
                  const mine = index;
                  return (
                    <div
                      key={option.key}
                      id={optionId(mine)}
                      role="option"
                      aria-selected={mine === active}
                      className={mine === active ? "topsearch-option active" : "topsearch-option"}
                      // Focus stays in the box, which points at the option it has reached; an
                      // option can still take focus, and Enter on it opens it.
                      tabIndex={-1}
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={() => choose(option)}
                      onKeyDown={(event) => event.key === "Enter" && choose(option)}
                    >
                      <span className="topsearch-name">{option.name}</span>
                      {option.muted ? <span className="topsearch-muted">{option.muted}</span> : null}
                    </div>
                  );
                })}
              </div>
            ))
          )}
        </div>
      ) : null}
    </div>
  );
}
