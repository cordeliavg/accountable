import { Link, NavLink } from "react-router";
import { useSaveColorMode, useSettings } from "../api/hooks";
import { storedColorMode } from "../lib/colorMode";
import { Icon } from "./Icon";

export const SECTIONS = [
  { to: "/", label: "Dashboard" },
  { to: "/organizations", label: "Organizations" },
  { to: "/contacts", label: "Contacts" },
  { to: "/deals", label: "Deals" },
  { to: "/pipeline", label: "Pipeline" },
] as const;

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
      <ColorModeToggle />
    </header>
  );
}

/**
 * Switches between light and dark (R45). Its label says what it will do. Until the saved mode
 * loads it shows the browser's copy and waits, since a failed save would have nothing to go back to.
 */
function ColorModeToggle() {
  const saved = useSettings().data?.color_mode;
  const mode = saved ?? storedColorMode();
  const save = useSaveColorMode();
  const next = mode === "dark" ? "light" : "dark";
  const label = `Switch to ${next} mode`;
  return (
    <button
      type="button"
      className="modetoggle"
      aria-label={label}
      title={label}
      disabled={saved === undefined}
      onClick={() => save.mutate(next)}
    >
      <Icon name={mode === "dark" ? "sun" : "moon"} />
    </button>
  );
}
