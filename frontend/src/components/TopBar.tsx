import { DropdownMenu } from "radix-ui";
import { Link, NavLink, useLocation } from "react-router";
import { useCopilot } from "../copilot/CopilotProvider";
import { PANEL_ID } from "../copilot/CopilotPanel";
import { Icon } from "./Icon";
import { TopSearch } from "./TopSearch";
import { UserMenu } from "./UserMenu";

export const SECTIONS = [
  { to: "/", label: "Dashboard" },
  { to: "/organizations", label: "Organizations" },
  { to: "/contacts", label: "Contacts" },
  { to: "/deals", label: "Deals" },
  { to: "/pipeline", label: "Pipeline" },
] as const;

/**
 * The groups after the CRM's sections (R74): Sales, and Purchases with Bills.
 */
export const GROUPS = [
  {
    label: "Sales",
    sections: [
      { to: "/quotes", label: "Quotes" },
      { to: "/invoices", label: "Invoices" },
      { to: "/products", label: "Products" },
    ],
  },
  { label: "Purchases", sections: [{ to: "/bills", label: "Bills" }] },
] as const;

type Group = (typeof GROUPS)[number];

/**
 * A group's button, a filled pill while one of its sections is open, and its menu of sections.
 * Radix's dropdown menu gives it its keyboard: the arrows move, Enter opens a section, and
 * Escape closes it with focus back on the button.
 */
function NavGroup({ group }: { group: Group }) {
  const { pathname } = useLocation();
  const current = group.sections.some((s) => pathname === s.to || pathname.startsWith(`${s.to}/`));
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <button
          type="button"
          className={current ? "navgroup active" : "navgroup"}
          aria-current={current ? "page" : undefined}
        >
          {group.label}
          <Icon name="chevron" />
        </button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content className="usermenu navmenu" align="start" sideOffset={8}>
          {group.sections.map((s) => {
            const here = pathname === s.to || pathname.startsWith(`${s.to}/`);
            return (
              <DropdownMenu.Item key={s.to} asChild className="usermenu-item">
                <Link to={s.to} aria-current={here ? "page" : undefined}>
                  {s.label}
                  {here && (
                    <span className="usermenu-check">
                      <Icon name="check" />
                    </span>
                  )}
                </Link>
              </DropdownMenu.Item>
            );
          })}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

/** Opens and closes the Copilot panel (R57), and says it's pressed while the panel is open. */
function CopilotButton() {
  const { open, toggle, button } = useCopilot();
  return (
    <button
      ref={button}
      type="button"
      className={open ? "copilot-button active" : "copilot-button"}
      aria-pressed={open}
      aria-controls={PANEL_ID}
      onClick={toggle}
    >
      <Icon name="chat" />
      Copilot
    </button>
  );
}

/** The shared top bar: the wordmark, the sections and their groups (R74), the Copilot (R57), the search (R52) and the user menu (R50). */
export function TopBar() {
  return (
    <header className="topbar">
      <Link to="/" className="brand" aria-label="Accountable, go to the dashboard">
        <span className="mark" aria-hidden="true" />
        Accountable
      </Link>
      <nav className="topnav" aria-label="Sections">
        {SECTIONS.map((s) => (
          <NavLink
            key={s.to}
            to={s.to}
            end={s.to === "/"}
            className={({ isActive }) => (isActive ? "active" : undefined)}
          >
            {s.label}
          </NavLink>
        ))}
        {GROUPS.map((group) => (
          <NavGroup key={group.label} group={group} />
        ))}
      </nav>
      <div className="topbar-end">
        <CopilotButton />
        <TopSearch />
        <UserMenu />
      </div>
    </header>
  );
}
