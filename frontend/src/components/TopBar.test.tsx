import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { describe, expect, it } from "vitest";
import { TopBar } from "./TopBar";

describe("TopBar", () => {
  it("shows the five sections and marks the current one", () => {
    render(
      <MemoryRouter initialEntries={["/deals"]}>
        <TopBar />
      </MemoryRouter>,
    );
    const nav = screen.getByRole("navigation", { name: "Sections" });
    const links = Array.from(nav.querySelectorAll("a")).map((a) => a.textContent);
    expect(links).toEqual(["Dashboard", "Organizations", "Contacts", "Deals", "Pipeline"]);
    expect(screen.getByRole("link", { name: "Deals" })).toHaveClass("active");
    expect(screen.getByRole("link", { name: "Dashboard" })).not.toHaveClass("active");
  });
});
