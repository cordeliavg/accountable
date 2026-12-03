import { Link, NavLink } from "react-router";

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
    </header>
  );
}
