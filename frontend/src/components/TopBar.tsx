import { Link, NavLink } from "react-router";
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

/** The shared top bar: the wordmark, the sections, the Copilot (R57), the search (R52) and the user menu (R50). */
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
      </nav>
      <div className="topbar-end">
        <CopilotButton />
        <TopSearch />
        <UserMenu />
      </div>
    </header>
  );
}
